#include "gb_net.h"
#include <WiFi.h>
#include <WiFiUdp.h>
#include "gb_store.h"
#include "gb_ui.h"
#include "gb_app.h"

#define GB_DISCOVER_PORT 8788
#define GB_LOCAL_PORT    8789
#define GB_HELLO_EVERY   2500
#define GB_STATE_EVERY   45000
#define GB_FLUSH_EVERY   3000

static WiFiUDP  udp;
static int      gLink     = GB_LINK_OFF;
static bool     started   = false;
static uint32_t tHello    = 0;
static uint32_t tState    = 0;
static uint32_t tFlush    = 0;

static String   bridgeIp;
static uint16_t bridgePort = 8787;
static String   devCode    = "000000";
static String   childName;
static String   childId;                 /* 当前孩子 id，/state 和上报都带它 */
static time_t   srvTime    = 0;
static uint32_t srvMs      = 0;
static bool     srvValid   = false;

/* 孩子列表：最多 8 个，NVS 里存成 "id|name;id|name" */
#define GB_MAX_KIDS 8
static String   kidId[GB_MAX_KIDS];
static String   kidName[GB_MAX_KIDS];
static int      kidN = 0;
static uint32_t tKids = 0;
static bool     kidsTried = false;

static void saveKids()
{
    String s;
    for (int i = 0; i < kidN; i++) {
        if (i) s += ";";
        s += kidId[i] + "|" + kidName[i];
    }
    gb_store_set("kids", s);
    gb_store_set("kidact", childId);
    gb_store_set("child", childName);
}

static void loadKids()
{
    String s = gb_store_str("kids", "");
    kidN = 0;
    int pos = 0;
    while (pos < (int)s.length() && kidN < GB_MAX_KIDS) {
        int end = s.indexOf(';', pos);
        String item = (end < 0) ? s.substring(pos) : s.substring(pos, end);
        int bar = item.indexOf('|');
        if (bar > 0) {
            kidId[kidN] = item.substring(0, bar);
            kidName[kidN] = item.substring(bar + 1);
            kidN++;
        }
        if (end < 0) break;
        pos = end + 1;
    }
    childId = gb_store_str("kidact", "");
    if (childId.length() == 0 && kidN > 0) childId = kidId[0];
    if (childName.length() == 0 && kidN > 0) {
        for (int i = 0; i < kidN; i++) if (kidId[i] == childId) childName = kidName[i];
    }
}

/* ---------- 极简 JSON 取值（不引 ArduinoJson，省 30KB flash） ---------- */
static String jsonStr(const String& s, const char* key)
{
    String k = "\""; k += key; k += "\":\"";
    int i = s.indexOf(k);
    if (i < 0) return "";
    i += k.length();
    int j = s.indexOf('"', i);
    if (j < 0) return "";
    return s.substring(i, j);
}

static long jsonNum(const String& s, const char* key)
{
    String k = "\""; k += key; k += "\":";
    int i = s.indexOf(k);
    if (i < 0) return -1;
    i += k.length();
    while (i < (int)s.length() && s[i] == ' ') ++i;
    int j = i;
    if (j < (int)s.length() && s[j] == '-') ++j;
    while (j < (int)s.length() && isdigit((unsigned char)s[j])) ++j;
    if (j == i) return -1;
    return s.substring(i, j).toInt();
}

/* ---------- HTTP ---------- */
static bool httpRequest(const String& req, String& body)
{
    if (bridgeIp.length() == 0) return false;
    WiFiClient c;
    c.setTimeout(2);
    if (!c.connect(bridgeIp.c_str(), bridgePort)) return false;

    c.print(req);

    /* 按 Content-Length 收满就立刻走人。以前是「900ms 没新数据才退出」，
       每个请求都白等 0.9 秒，按键自然像卡住。 */
    String   raw;
    int      headerEnd = -1;
    int      cl        = -1;
    uint32_t t0        = millis();
    while (millis() - t0 < 2500) {
        while (c.available()) raw += (char)c.read();
        if (headerEnd < 0) {
            headerEnd = raw.indexOf("\r\n\r\n");
            if (headerEnd >= 0) {
                int ci = raw.indexOf("Content-Length:");
                cl = (ci >= 0) ? raw.substring(ci + 15).toInt() : 0;
                if (cl < 0) cl = 0;
            }
        }
        if (headerEnd >= 0 && (int)raw.length() >= headerEnd + 4 + cl) break;
        if (raw.length() > 32768) break;
        if (!c.connected() && !c.available()) break;
        delay(2);
    }
    c.stop();

    if (headerEnd < 0) { body = ""; return false; }
    int sp = raw.indexOf(' ');
    if (sp > 0 && raw.substring(sp + 1, sp + 4) != "200") { body = ""; return false; }
    body = raw.substring(headerEnd + 4);
    return body.length() > 0;
}

static bool httpGet(const String& path, String& body)
{
    String req = "GET " + path + " HTTP/1.1\r\nHost: " + bridgeIp +
                 "\r\nX-Device-Token: " + gb_store_str("token", "") +
                 "\r\nConnection: close\r\n\r\n";
    return httpRequest(req, body);
}

static bool httpPost(const String& path, const String& json)
{
    String req = "POST " + path + " HTTP/1.1\r\nHost: " + bridgeIp +
                 "\r\nX-Device-Token: " + gb_store_str("token", "") +
                 "\r\nContent-Type: application/json\r\nContent-Length: " +
                 String(json.length()) + "\r\nConnection: close\r\n\r\n" + json;
    String body;
    return httpRequest(req, body);
}

/* ---------- 发现 ---------- */
static void sendHello()
{
    String j = "{\"gb\":\"hello\",\"dev\":\"" + devCode + "\",\"fw\":1";
    /* 板子没法让人输入配对码：默认不带 code，电脑端开着配对窗口就收；
       如果哪天在串口手写了 code，就带上它强制校验 */
    String code = gb_store_str("code", "");
    if (code.length()) { j += ",\"code\":\"" + code + "\""; }
    /* 已经拿到过令牌就带上，电脑端认得出是老设备，重启后不必重新配对 */
    String token = gb_store_str("token", "");
    if (token.length()) { j += ",\"token\":\"" + token + "\""; }
    j += "}";
    udp.beginPacket(IPAddress(255, 255, 255, 255), GB_DISCOVER_PORT);
    udp.write((const uint8_t*)j.c_str(), j.length());
    udp.endPacket();
}

static void readReplies()
{
    while (true) {
        int sz = udp.parsePacket();
        if (sz <= 0) break;
        char buf[256];
        int n = udp.read(buf, sizeof(buf) - 1);
        if (n <= 0) continue;
        buf[n] = 0;
        String s(buf);
        if (s.indexOf("\"bridge\"") < 0) continue;

        String token = jsonStr(s, "token");
        String child = jsonStr(s, "child");
        long   port  = jsonNum(s, "port");
        if (token.length() == 0) continue;

        bridgeIp = udp.remoteIP().toString();
        if (port > 0) bridgePort = (uint16_t)port;
        gb_store_set("token", token);
        if (child.length()) { gb_store_set("child", child); childName = child; }
        Serial.printf("[gb] 配对成功 bridge=%s:%u child=%s\n",
                      bridgeIp.c_str(), bridgePort, childName.c_str());
        gLink = GB_LINK_PAIRED;
        tState = 0;                       /* 立刻拉一次 /state */
    }
}

/* ---------- 上报 ---------- */
static String buildEvent(uint16_t minutes, const String& note, time_t now, const char* actId)
{
    struct tm tmv;
    time_t lt = now + 8 * 3600;
    gmtime_r(&lt, &tmv);
    char at[32];
    snprintf(at, sizeof(at), "%04d-%02d-%02dT%02d:%02d:%02d+08:00",
             tmv.tm_year + 1900, tmv.tm_mon + 1, tmv.tm_mday,
             tmv.tm_hour, tmv.tm_min, tmv.tm_sec);

    String j = "{\"id\":\"evt-gb-";
    j += devCode;
    j += "-";
    j += String((uint32_t)(now & 0xFFFF));
    j += "\",\"type\":\"checkin\",\"at\":\"";
    j += at;
    j += "\",\"payload\":{\"uid\":\"homework\",\"activityId\":\"";
    j += (actId && *actId) ? actId : "act_homework";
    j += "\",\"minutes\":";
    j += String(minutes);
    if (childId.length()) { j += ",\"childId\":\"" + childId + "\""; }
    j += ",\"note\":\"" + note + "\"}}";
    return j;
}

void gb_net_publish(uint16_t minutes, const String& note)
{
    gb_net_publish_act(minutes, note, nullptr);
}

void gb_net_publish_act(uint16_t minutes, const String& note, const char* actId)
{
    time_t now = srvValid ? (srvTime + (millis() - srvMs) / 1000) : 0;
    if (now == 0) return;      /* 从没校过时：不伪造时间，留给上层提示 */
    gb_store_queue_push(buildEvent(minutes, note, now, actId));
    tFlush = 0;                /* 下一轮 poll 立刻尝试发 */
}

bool gb_net_get(const String& path, String& body)
{
    return httpGet(path, body);
}

static bool flushOne()
{
    String j;
    if (!gb_store_queue_at(0, j)) return false;
    if (!httpPost("/event", j)) return false;
    gb_store_queue_drop_front();
    Serial.printf("[gb] 上报成功，剩余队列 %d\n", gb_store_queue_len());
    return true;
}

/* ---------- 孩子列表 ---------- */
static void parseChildren(const String& body)
{
    int n = 0;
    int pos = 0;
    while (n < GB_MAX_KIDS) {
        int ki = body.indexOf("\"id\":\"", pos);
        if (ki < 0) break;
        int idStart = ki + 6;
        int idEnd = body.indexOf('"', idStart);
        if (idEnd < 0) break;
        int ni = body.indexOf("\"name\":\"", idEnd);
        if (ni < 0) break;
        int nStart = ni + 8;
        int nEnd = body.indexOf('"', nStart);
        if (nEnd < 0) break;
        kidId[n] = body.substring(idStart, idEnd);
        kidName[n] = body.substring(nStart, nEnd);
        n++;
        pos = nEnd + 1;
    }
    if (n > 0) {
        kidN = n;
        /* 当前孩子如果不在列表里，回到第一个 */
        bool found = false;
        for (int i = 0; i < kidN; i++) if (kidId[i] == childId) { childName = kidName[i]; found = true; }
        if (!found) {
            childId = kidId[0];
            childName = kidName[0];
        }
        saveKids();
        Serial.printf("[gb] 孩子 %d 个，当前 %s\n", kidN, childName.c_str());
    }
}

void gb_net_poll_children()
{
    if (gLink != GB_LINK_PAIRED) return;
    if (kidN > 0 && kidsTried) return;
    uint32_t now = millis();
    if (tKids && now - tKids < 5000) return;   /* 失败别猛刷 */
    tKids = now;
    String body;
    if (httpGet("/children", body)) {
        parseChildren(body);
        kidsTried = true;
    } else {
        Serial.println("[gb] /children 失败");
    }
}

int gb_net_kid_count() { return kidN; }
const char* gb_net_kid_name(int i) { return (i >= 0 && i < kidN) ? kidName[i].c_str() : ""; }
const char* gb_net_kid_id(int i) { return (i >= 0 && i < kidN) ? kidId[i].c_str() : ""; }

void gb_net_kid_select(const String& id, const String& name)
{
    childId = id;
    childName = name;
    saveKids();
    tState = 0;        /* 立刻按新孩子拉一次 /state */
    Serial.printf("[gb] 切到 %s\n", childName.c_str());
}

/* ---------- 生命周期 ---------- */
void gb_net_begin()
{
    String ssid = gb_store_str("ssid", "");
    String pass = gb_store_str("pass", "");
    childName   = gb_store_str("child", "");
    loadKids();

    /* 设备码取 eFuse MAC 的低 3 字节：WiFi 还没起来时也能拿到，稳定不变 */
    uint64_t chip = ESP.getEfuseMac();
    char b[8];
    /* getEfuseMac 返回值的低位字节是 MAC[0]，故 MAC[3..5] 在 bit24/32/40 */
    snprintf(b, sizeof(b), "%02X%02X%02X",
             (uint8_t)(chip >> 24), (uint8_t)(chip >> 32), (uint8_t)(chip >> 40));
    devCode = b;

    if (ssid.length() == 0) {
        Serial.println("[gb] 没配 WiFi，进离线模式");
        return;
    }

    WiFi.mode(WIFI_STA);
    WiFi.setSleep(false);
    WiFi.begin(ssid.c_str(), pass.c_str());
    udp.begin(GB_LOCAL_PORT);
    started = true;
    Serial.printf("[gb] 连 WiFi: %s\n", ssid.c_str());
}

void gb_net_poll()
{
    if (!started) return;

    if (WiFi.status() != WL_CONNECTED) {
        if (gLink != GB_LINK_OFF) {
            gLink = GB_LINK_OFF;
            Serial.println("[gb] WiFi 掉了");
        }
        return;
    }

    uint32_t now = millis();
    String token = gb_store_str("token", "");
    gLink = (token.length() && bridgeIp.length()) ? GB_LINK_PAIRED : GB_LINK_WIFI;

    /* 还没配对：广播找电脑 */
    if (gLink != GB_LINK_PAIRED) {
        if (now - tHello > GB_HELLO_EVERY) { tHello = now; sendHello(); }
    }
    readReplies();

    if (gLink == GB_LINK_PAIRED) {
        gb_net_poll_children();

        /* 拉今日快照 + 校时 */
        if (tState == 0 || now - tState > GB_STATE_EVERY) {
            tState = now;
            String body;
            String path = "/state";
            if (childId.length()) path += "?child=" + childId;
            if (httpGet(path, body)) {
                long st = jsonNum(body, "serverTime");
                long mi = jsonNum(body, "minutes");
                String ch = jsonStr(body, "child");
                String cid = jsonStr(body, "childId");
                String dt = jsonStr(body, "date");
                if (ch.length()) childName = ch;
                if (cid.length() && cid != childId) { childId = cid; saveKids(); }
                if (st > 1700000000) { srvTime = (time_t)st; srvMs = millis(); srvValid = true; }
                /* 电脑端的累计分钟数是权威值，差的就对齐过去 */
                if (mi >= 0 && dt.length() == 10) gb_app_set_today((uint16_t)mi, dt);
                Serial.printf("[gb] /state ok serverTime=%ld minutes=%ld\n", st, mi);
            } else {
                Serial.println("[gb] /state 失败");
            }
        }

        /* 补传队列 */
        if (now - tFlush > GB_FLUSH_EVERY) {
            tFlush = now;
            if (gb_store_queue_len() > 0) flushOne();
        }
    }
}

int  gb_net_link()   { return gLink; }
bool gb_net_has_time() { return srvValid; }
long gb_net_time()   { return srvValid ? (long)(srvTime + (millis() - srvMs) / 1000) : 0; }
const char* gb_net_child() { return childName.c_str(); }
const char* gb_net_dev()   { return devCode.c_str(); }
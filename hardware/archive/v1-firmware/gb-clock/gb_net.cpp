// gb_net.cpp — WiFi + UDP 发现 + 配对 + 快照 + 上报 + 校时
#include "gb_net.h"
#include "gb_store.h"

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <esp_timer.h>
#include <math.h>

static const uint16_t DISCO_PORT = 8788;   // 桌面端监听
static const uint16_t BRIDGE_PORT = 8787;  // 家庭桥

static Preferences nv;
static WiFiUDP udp;

static char s_token[40] = {0};
static char s_ip[16] = {0};
static uint16_t s_port = BRIDGE_PORT;
static char s_child[24] = {0};
static char s_code[8] = {0};
static char s_ssid[33] = {0};
static char s_pass[65] = {0};

static uint32_t t_last_hello = 0;
static uint32_t t_last_snap = 0;
static uint32_t t_last_ping = 0;
static uint32_t t_last_flush = 0;
static uint32_t t_code_born = 0;

static int64_t s_epoch_base = 0;   // 校时基准：epoch 秒
static int64_t s_us_base = 0;      // 与之对应的 esp_timer 微秒

static uint32_t s_evt_seq = 0;

// ---------- 时间 ----------
int64_t gb_epoch_now() {
  if (s_epoch_base == 0) return 0;
  return s_epoch_base + (esp_timer_get_time() - s_us_base) / 1000000;
}

void gb_iso(int64_t epoch, char out[26]) {
  int64_t t = epoch + 8 * 3600;              // 固定 +08:00，家用不需要时区库
  int64_t days = t / 86400;
  int rem = (int)(t % 86400);
  if (rem < 0) { rem += 86400; days -= 1; }

  // Howard Hinnant 的 days -> y/m/d
  int64_t z = days + 719468;
  int64_t era = (z >= 0 ? z : z - 146096) / 146097;
  uint32_t doe = (uint32_t)(z - era * 146097);
  uint32_t yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
  int64_t y = (int64_t)yoe + era * 400;
  uint32_t doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  uint32_t mp = (5 * doy + 2) / 153;
  uint32_t d = doy - (153 * mp + 2) / 5 + 1;
  uint32_t m = mp < 10 ? mp + 3 : mp - 9;
  if (m <= 2) y++;

  int hh = rem / 3600, mm = (rem % 3600) / 60, ss = rem % 60;
  snprintf(out, 26, "%04d-%02d-%02dT%02d:%02d:%02d+08:00",
           (int)y, (int)m, (int)d, hh, mm, ss);
}

// ---------- 状态 ----------
bool net_online() { return WiFi.status() == WL_CONNECTED; }
bool net_paired() { return s_token[0] != 0; }
const char *net_pair_code() { return s_code; }
uint16_t net_pair_left_s() {
  uint32_t used = (millis() - t_code_born) / 1000;
  return used < 300 ? (uint16_t)(300 - used) : 0;
}

static void gen_code() {
  snprintf(s_code, sizeof(s_code), "%06u", (unsigned)(esp_random() % 1000000u));
  t_code_born = millis();
}

static void load_cfg() {
  nv.begin("gbnet", false);
  nv.getString("tok", s_token, sizeof(s_token));
  nv.getString("ip", s_ip, sizeof(s_ip));
  s_port = (uint16_t)nv.getUShort("port", BRIDGE_PORT);
  nv.getString("child", s_child, sizeof(s_child));
  nv.getString("ssid", s_ssid, sizeof(s_ssid));
  nv.getString("pass", s_pass, sizeof(s_pass));
}

static void save_cfg() {
  nv.putString("tok", s_token);
  nv.putString("ip", s_ip);
  nv.putUShort("port", s_port);
  nv.putString("child", s_child);
  nv.putString("ssid", s_ssid);
  nv.putString("pass", s_pass);
}

void net_begin(const char *ssid, const char *pass) {
  load_cfg();
  if (ssid && ssid[0]) { strncpy(s_ssid, ssid, sizeof(s_ssid) - 1); strncpy(s_pass, pass, sizeof(s_pass) - 1); }

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);                    // 关省电，计时上报别抖
  WiFi.begin(s_ssid, s_pass);

  if (!net_paired()) gen_code();
  udp.begin(0);
}

// ---------- 发现与配对 ----------
static void hello_broadcast() {
  char msg[128];
  snprintf(msg, sizeof(msg),
           "{\"gb\":\"hello\",\"code\":\"%s\",\"dev\":\"%06X\",\"fw\":%d}",
           s_code, (unsigned)(ESP.getEfuseMac() & 0xFFFFFF), 1);
  udp.beginPacket(IPAddress(255, 255, 255, 255), DISCO_PORT);
  udp.write((const uint8_t *)msg, strlen(msg));
  udp.endPacket();
}

static void hello_receive() {
  int len = udp.parsePacket();
  if (len <= 0) return;
  char buf[200];
  int n = udp.read(buf, sizeof(buf) - 1);
  if (n <= 0) return;
  buf[n] = 0;

  JsonDocument doc;
  if (deserializeJson(doc, buf)) return;
  if (strcmp(doc["gb"] | "", "bridge") != 0) return;

  const char *tok = doc["token"] | "";
  if (tok[0]) {
    strncpy(s_token, tok, sizeof(s_token) - 1);
    snprintf(s_ip, sizeof(s_ip), "%u.%u.%u.%u",
             udp.remoteIP()[0], udp.remoteIP()[1], udp.remoteIP()[2], udp.remoteIP()[3]);
    s_port = (uint16_t)(doc["port"] | BRIDGE_PORT);
    strncpy(s_child, doc["child"] | "", sizeof(s_child) - 1);
    save_cfg();
    Serial.printf("[gb] 已配对 -> %s:%u child=%s\n", s_ip, s_port, s_child);
  }
}

// ---------- HTTP ----------
static String base_url(const char *path) {
  String u = "http://";
  u += s_ip;
  u += ":";
  u += s_port;
  u += path;
  return u;
}

TodaySnap net_snapshot() {
  static TodaySnap cache;                 // 节流期间返回上一次结果，别让 UI 误判离线
  TodaySnap s;
  if (!net_online() || !net_paired()) return s;
  if (t_last_snap != 0 && millis() - t_last_snap < 30000) return cache;
  t_last_snap = millis();

  WiFiClient c;
  HTTPClient http;
  String u = base_url("/state");
  if (s_child[0]) { u += "?child="; u += s_child; }
  http.setTimeout(6000);
  if (!http.begin(c, u)) return s;
  http.addHeader("X-Device-Token", s_token);
  int code = http.GET();
  if (code == 200) {
    JsonDocument doc;
    if (!deserializeJson(doc, http.getString())) {
      s.done = doc["done"] | 0;
      s.total = doc["total"] | 0;
      s.minutes = doc["minutes"] | 0;
      s.streak = doc["streak"] | 0;
      strncpy(s.child, doc["child"] | "", sizeof(s.child) - 1);
      int64_t st = doc["serverTime"] | 0;
      if (st > 1600000000) {                 // 合理的时间才拿来校时
        s_epoch_base = st;
        s_us_base = esp_timer_get_time();
      }
      s.ok = true;
    }
  }
  http.end();
  if (s.ok) cache = s;
  return s;
}

bool net_send_checkin(const char *actId, uint32_t minutes, int64_t startEpoch, const char *note) {
  if (!net_online() || !net_paired()) return false;

  char at[26];
  int64_t now = gb_epoch_now();
  if (now == 0) return false;                // 没校时就不上报，避免被 5 分钟窗口拒
  gb_iso(now, at);

  char noteBuf[64];
  if (startEpoch > 0) {
    char s1[26], s2[26];
    gb_iso(startEpoch, s1);
    gb_iso(now, s2);
    snprintf(noteBuf, sizeof(noteBuf), "段 %.11s-%.11s", s1 + 11, s2 + 11);
  } else {
    snprintf(noteBuf, sizeof(noteBuf), "离线记录");
  }

  char body[320];
  snprintf(body, sizeof(body),
           "{\"id\":\"evt-gb-%06X-%lu\",\"type\":\"checkin\",\"at\":\"%s\","
           "\"payload\":{\"uid\":\"%s\",\"activityId\":\"%s\",\"minutes\":%lu,\"note\":\"%s\"}}",
           (unsigned)(esp_random() & 0xFFFFFF), (unsigned long)(++s_evt_seq),
           at, actId, actId, (unsigned long)minutes, noteBuf);

  WiFiClient c;
  HTTPClient http;
  http.setTimeout(8000);
  if (!http.begin(c, base_url("/event"))) return false;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", s_token);
  int code = http.POST((uint8_t *)body, strlen(body));
  String resp = http.getString();
  http.end();

  if (code == 200 && resp.indexOf("\"ok\":true") >= 0) {
    Serial.printf("[gb] 上报成功 %s %lu 分\n", actId, (unsigned long)minutes);
    return true;
  }
  Serial.printf("[gb] 上报失败 %d %s\n", code, resp.c_str());
  return false;
}

static void ping_once() {
  WiFiClient c;
  HTTPClient http;
  http.setTimeout(4000);
  if (!http.begin(c, base_url("/ping"))) return;
  http.addHeader("X-Device-Token", s_token);
  http.GET();
  http.end();
}

static void flush_queue() {
  if (!net_paired() || !net_online()) return;
  PendingRec r;
  for (int i = 0; i < 5 && store_count() > 0; i++) {
    if (!store_pop(r)) break;
    if (!net_send_checkin(r.act, r.minutes, r.start, "补传")) {
      store_push(r);          // 失败放回队尾，下一轮再试
      break;
    }
  }
}

void net_tick() {
  if (!net_online()) {
    if (millis() - t_last_hello > 5000) {
      t_last_hello = millis();
      WiFi.reconnect();
    }
    return;
  }

  if (!net_paired()) {
    if (millis() - t_last_hello > 2500) {
      t_last_hello = millis();
      hello_broadcast();
      if (net_pair_left_s() == 0) gen_code();   // 窗口过了换一个码，防止被猜
    }
    hello_receive();
    return;
  }

  if (millis() - t_last_ping > 60000) { t_last_ping = millis(); ping_once(); }
  if (millis() - t_last_flush > 3000) { t_last_flush = millis(); flush_queue(); }
}

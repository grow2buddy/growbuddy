#include "gb_prov.h"
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include "gb_store.h"
#include "gb_net.h"

#define GB_AP_PASS   "growbuddy2026"
#define GB_AP_MAXN   12

static WebServer  http(80);
static DNSServer  dns;
static bool       active = false;
static String     apSsid;
static String     scanOpts;          /* 预先拼好的 <datalist> 选项 */
static String     curSsid;           /* NVS 里现有的 SSID，做默认值 */
static bool       maybeRestart = false;
static uint32_t   savedAtMs = 0;

static String esc(const String& s)
{
    String o;
    o.reserve(s.length() + 8);
    for (size_t i = 0; i < s.length(); i++) {
        char c = s[i];
        if (c == '&') o += "&amp;";
        else if (c == '<') o += "&lt;";
        else if (c == '>') o += "&gt;";
        else if (c == '"') o += "&quot;";
        else o += c;
    }
    return o;
}

static void scanNetworks()
{
    scanOpts = "";
    WiFi.mode(WIFI_STA);
    WiFi.disconnect(false, false);   /* 不擦 NVS，只是停下来好扫描 */
    delay(200);
    int n = WiFi.scanNetworks(false, false);
    Serial.printf("[gb] 扫到 %d 个 SSID\n", n);

    /* 同一个名字会有多个 BSSID（2.4G 多天线/扩展器），按名字去重，留信号最强的 */
    String names[GB_AP_MAXN];
    int    rssis[GB_AP_MAXN];
    int    cnt = 0;
    for (int i = 0; i < n; i++) {
        String s = WiFi.SSID(i);
        if (s.length() == 0) continue;
        int r = WiFi.RSSI(i);
        int found = -1;
        for (int k = 0; k < cnt; k++) if (names[k] == s) { found = k; break; }
        if (found >= 0) {
            if (r > rssis[found]) rssis[found] = r;
        } else if (cnt < GB_AP_MAXN) {
            names[cnt] = s;
            rssis[cnt] = r;
            cnt++;
        }
    }
    /* 信号强的排前面（冒泡，最多 12 个） */
    for (int i = 0; i < cnt; i++) {
        for (int k = i + 1; k < cnt; k++) {
            if (rssis[k] > rssis[i]) {
                int tr = rssis[i]; rssis[i] = rssis[k]; rssis[k] = tr;
                String ts = names[i]; names[i] = names[k]; names[k] = ts;
            }
        }
    }
    for (int i = 0; i < cnt; i++) {
        scanOpts += "<option value=\"" + esc(names[i]) + "\">" + esc(names[i]) + "</option>";
    }
    WiFi.scanDelete();
}

static String pageHtml()
{
    String h;
    h.reserve(2400);
    h += F("<!doctype html><html lang=zh><head><meta charset=utf-8>");
    h += F("<meta name=viewport content=\"width=device-width,initial-scale=1\">");
    h += F("<title>GrowBuddy 配网</title><style>");
    h += F("body{font-family:-apple-system,'PingFang SC',sans-serif;margin:0;padding:20px;background:#f4f4f5;color:#111}");
    h += F("h1{font-size:20px;margin:0 0 4px}p.sub{color:#666;font-size:13px;margin:0 0 18px}");
    h += F(".card{background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 3px rgba(0,0,0,.08)}");
    h += F("label{display:block;font-size:13px;color:#555;margin:14px 0 6px}");
    h += F("input{width:100%;box-sizing:border-box;padding:12px;font-size:16px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#111}");
    h += F("button{width:100%;margin-top:20px;padding:14px;font-size:17px;border:0;border-radius:10px;background:#111;color:#fff}");
    h += F(".tip{font-size:12px;color:#888;margin-top:12px;line-height:1.6}");
    h += F("</style></head><body>");
    h += F("<h1>GrowBuddy 配网</h1><p class=sub>家庭作业钟 · 设备 ");
    h += esc(gb_net_dev());
    h += F("</p><div class=card><form method=post action=/save>");
    h += F("<label>WiFi 名称</label><input name=ssid list=wl value=\"");
    h += esc(curSsid);
    h += F("\" placeholder=\"选择或直接输入\"><datalist id=wl>");
    h += scanOpts;
    h += F("</datalist>");
    h += F("<label>WiFi 密码</label><input name=pass type=password placeholder=\"开放网络可留空\">");
    h += F("<button type=submit>保存并重启</button></form>");
    h += F("<div class=tip>只支持 2.4G 频段。保存后设备自动重启并联网，屏幕右上角会显示“已连接”。</div>");
    h += F("</div></body></html>");
    return h;
}

static String doneHtml(const String& ssid)
{
    String h;
    h += F("<!doctype html><html lang=zh><head><meta charset=utf-8>");
    h += F("<meta name=viewport content=\"width=device-width,initial-scale=1\">");
    h += F("<style>body{font-family:-apple-system,'PingFang SC',sans-serif;padding:24px;background:#f4f4f5;color:#111}");
    h += F("h1{font-size:20px}p{color:#555;font-size:14px;line-height:1.7}</style></head><body>");
    h += F("<h1>已保存</h1><p>设备正在重启并连接 ");
    h += esc(ssid);
    h += F("<br>约 10 秒后屏幕右上角应显示“已连接”。<br>连不上就重新长按侧键进入配网（或串口敲 ap）。</p>");
    h += F("</body></html>");
    return h;
}

static void onSave()
{
    String ssid = http.arg("ssid");
    String pass = http.arg("pass");
    ssid.trim();
    if (ssid.length() == 0 || ssid.length() > 32) {
        http.send(200, "text/html; charset=utf-8", pageHtml());
        return;
    }
    gb_store_set("ssid", ssid);
    gb_store_set("pass", pass);
    Serial.printf("[gb] 配网保存 ssid=%s pass=%s\n", ssid.c_str(),
                  pass.length() ? "(已设置)" : "(空)");
    http.send(200, "text/html; charset=utf-8", doneHtml(ssid));
    maybeRestart = true;
    savedAtMs = millis();
}

bool gb_prov_active() { return active; }
const char* gb_prov_ap_ssid() { return apSsid.c_str(); }

void gb_prov_start()
{
    if (active) return;

    curSsid = gb_store_str("ssid", "");
    apSsid  = String("GrowBuddy-") + gb_net_dev();

    scanNetworks();                 /* 必须在 AP 模式之前扫 */

    WiFi.mode(WIFI_AP);
    delay(100);
    bool ok = WiFi.softAP(apSsid.c_str(), GB_AP_PASS);
    if (!ok) {
        Serial.println("[gb] 开热点失败");
        return;
    }
    dns.start(53, "*", WiFi.softAPIP());

    http.on("/", HTTP_GET, []() { http.send(200, "text/html; charset=utf-8", pageHtml()); });
    http.on("/save", HTTP_POST, []() { onSave(); });
    http.on("/favicon.ico", HTTP_GET, []() { http.send(204, "text/plain", ""); });
    http.on("/status", HTTP_GET, []() {
        String j = "{\"prov\":true,\"ap\":\"" + apSsid + "\",\"ssid\":\"" + curSsid + "\"}";
        http.send(200, "application/json", j);
    });
    http.onNotFound([]() {
        /* captive portal：安卓/iOS 探测页也指到配网页 */
        http.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
        http.send(302, "text/plain", "");
    });
    http.begin();

    active = true;
    Serial.printf("[gb] 配网模式 热点=%s 密码=%s 地址=http://%s/\n",
                  apSsid.c_str(), GB_AP_PASS, WiFi.softAPIP().toString().c_str());
}

void gb_prov_poll()
{
    if (!active) return;
    dns.processNextRequest();
    http.handleClient();

    if (maybeRestart && millis() - savedAtMs > 1200) {
        Serial.println("[gb] 配网完成，重启");
        delay(50);
        ESP.restart();
    }
}
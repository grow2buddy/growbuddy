/*
 * gb-checkin-clock.ino — GrowBuddy 智能打卡钟（B 档推荐配置）固件骨架
 *
 * 状态：草稿，未编译验证。接口与数据模型按 docs/hardware-checkin.md 以及
 *       src/main/homebridge/{server,events}.ts、src/shared/types.ts 的真实约束写。
 *
 * 硬件：ESP32-S3-WROOM-1-N8R2 / 1.28" GC9A01 240x240 圆屏 / EC11 编码器 /
 *       完成键 / WS2812B x8 / DS3231 / 无源蜂鸣器
 *
 * 依赖库（Library Manager）：
 *   - TFT_eSPI         需在 User_Setup.h 选 GC9A01_DRIVER 并按文档配引脚
 *   - Adafruit NeoPixel
 *   - ArduinoJson 7.x
 *   - RTClib (Adafruit DS3231)
 *
 * 注意：/state 与 checkin.minutes 依赖后端改动，未改之前本设备只能计时，无法落库。
 */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <Wire.h>
#include <TFT_eSPI.h>
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include <RTClib.h>

// ---------- 引脚 ----------
#define PIN_ENC_A 15
#define PIN_ENC_B 16
#define PIN_ENC_SW 17
#define PIN_BTN_DONE 18
#define PIN_LED_RING 21
#define PIN_BUZ 47
#define PIN_VBAT 1

const int LEDS = 8;
TFT_eSPI tft = TFT_eSPI();
Adafruit_NeoPixel ring(LEDS, PIN_LED_RING, NEO_GRB + NEO_KHZ800);
RTC_DS3231 rtc;
Preferences prefs;
WebServer portal(80);

const char *FW_VERSION = "0.2.0-draft";
const int MIN_MINUTES = 1;    // 不足 60 秒不算完成
const int MAX_MINUTES = 240;  // 与后端 focus_done 的 0..240 对齐
const int RING_REF_MIN = 25;  // 进度环满格参考，非强制目标

// ---------- 配置 ----------
struct Config {
  String ssid, pass, host, token, deviceId;
  uint16_t port = 8787;
  String pairCode;
} cfg;

// ---------- 今日清单 ----------
struct Item {
  String id;
  String name;
  bool done;
  int minutes;
};
const int ITEM_MAX = 6;
Item items[ITEM_MAX];
int itemCount = 0;
int cursor = 0;
String childName = "";
int streak = 0;

// ---------- 计时 ----------
enum Mode { IDLE, SELECT, RUN, PAUSE, DONE } mode = IDLE;
uint32_t runStartMs = 0;    // millis
uint32_t accumMs = 0;       // 累计毫秒（暂停后继续）
int elapsedMin = 0;

// ---------- 离线队列 ----------
#define QMAX 10
String queue[QMAX];
int qCount = 0;
uint32_t seq = 0;

// ---------- 编码器 ----------
// 主循环里 1ms 采样解码，不用中断：EC11 抖动多，中断容易多计
uint8_t encPrev = 0;

// ---------- 存储 ----------
void loadConfig() {
  prefs.begin("gbcfg", true);
  cfg.ssid = prefs.getString("ssid", "");
  cfg.pass = prefs.getString("pass", "");
  cfg.host = prefs.getString("host", "");
  cfg.port = prefs.getUShort("port", 8787);
  cfg.pairCode = prefs.getString("code", "");
  cfg.token = prefs.getString("token", "");
  prefs.end();
  uint8_t mac[6];
  WiFi.macAddress(mac);
  char buf[24];
  snprintf(buf, sizeof(buf), "gb-clock-%02x%02x%02x", mac[3], mac[4], mac[5]);
  cfg.deviceId = buf;
}

void queueLoad() {
  prefs.begin("gbq", true);
  String blob = prefs.getString("q", "");
  prefs.end();
  qCount = 0;
  int s = 0;
  while (s < (int)blob.length() && qCount < QMAX) {
    int nl = blob.indexOf('\n', s);
    if (nl < 0) nl = blob.length();
    if (nl > s) queue[qCount++] = blob.substring(s, nl);
    s = nl + 1;
  }
}

void queueSave() {
  String blob;
  for (int i = 0; i < qCount; i++) { blob += queue[i]; blob += '\n'; }
  prefs.begin("gbq", false);
  prefs.putString("q", blob);
  prefs.end();
}

void queuePush(const String &line) {
  if (qCount >= QMAX) {  // 满则丢最旧
    for (int i = 1; i < QMAX; i++) queue[i - 1] = queue[i];
    qCount = QMAX - 1;
  }
  queue[qCount++] = line;
  queueSave();
}

// ---------- HTTP ----------
// 200 成功；409 = 事件重复，按成功处理
bool httpReq(const char *method, const String &path, const String &body, String &out) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  String url = "http://" + cfg.host + ":" + String(cfg.port) + path;
  if (!http.begin(url)) return false;
  http.setTimeout(2500);
  http.addHeader("Content-Type", "application/json");
  if (cfg.token.length()) http.addHeader("X-Device-Token", cfg.token);
  int code = (!strcmp(method, "GET")) ? http.GET() : http.POST(body);
  out = http.getString();
  http.end();
  return code == 200 || code == 409;
}

bool doPair() {
  String body = "{\"code\":\"" + cfg.pairCode + "\",\"deviceId\":\"" + cfg.deviceId +
                "\",\"name\":\"书桌打卡钟\",\"caps\":[\"checkin\",\"display\"]}";
  String out;
  if (!httpReq("POST", "/pair", body, out)) return false;
  JsonDocument doc;
  if (deserializeJson(doc, out)) return false;
  cfg.token = doc["token"] | "";
  if (!cfg.token.length()) return false;
  prefs.begin("gbcfg", false);
  prefs.putString("token", cfg.token);
  prefs.end();
  return true;
}

bool fetchState() {
  String out;
  if (!httpReq("GET", "/state", "", out)) return false;
  JsonDocument doc;
  if (deserializeJson(doc, out)) return false;
  childName = doc["child"] | "";
  streak = doc["streak"] | 0;
  itemCount = 0;
  JsonArray arr = doc["items"].as<JsonArray>();
  for (JsonObject it : arr) {
    if (itemCount >= ITEM_MAX) break;
    items[itemCount].id = it["id"] | "";
    items[itemCount].name = it["name"] | "";
    items[itemCount].done = it["done"] | false;
    items[itemCount].minutes = it["minutes"] | 0;
    itemCount++;
  }
  return itemCount > 0;
}

// ---------- 时间 ----------
String isoNow() {
  DateTime n = rtc.now();
  char buf[32];
  snprintf(buf, sizeof(buf), "%04d-%02d-%02dT%02d:%02d:%02d+08:00",
           n.year(), n.month(), n.day(), n.hour(), n.minute(), n.second());
  return String(buf);
}

// ---------- 上报 ----------
String buildEvent(int minutes) {
  seq++;
  char id[40];
  snprintf(id, sizeof(id), "evt-gbclock-%06lu", (unsigned long)seq);
  String s = "{\"id\":\"" + String(id) + "\",\"type\":\"checkin\",\"at\":\"" + isoNow() +
             "\",\"payload\":{\"uid\":\"" + items[cursor].id +
             "\",\"activityId\":\"" + items[cursor].id +
             "\",\"minutes\":" + String(minutes) + "}}";
  return s;
}

bool postEvent(const String &body) {
  String out;
  return httpReq("POST", "/event", body, out);
}

void flushQueue() {
  while (qCount > 0) {
    if (!postEvent(queue[0])) return;
    for (int i = 1; i < qCount; i++) queue[i - 1] = queue[i];
    qCount--;
    queueSave();
  }
}

// ---------- 蜂鸣 / 灯 ----------
void beep(int ms) { digitalWrite(PIN_BUZ, HIGH); delay(ms); digitalWrite(PIN_BUZ, LOW); }

int doneCount() {
  int n = 0;
  for (int i = 0; i < itemCount; i++) if (items[i].done) n++;
  return n;
}

void drawRing() {
  int lit = doneCount();
  for (int i = 0; i < LEDS; i++) {
    ring.setPixelColor(i, i < lit ? ring.Color(0, 120, 40) : ring.Color(6, 6, 6));
  }
  ring.show();
}

// ---------- 界面 ----------
void drawIdle() {
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawCentreString(childName.length() ? childName : "今天", 120, 34, 4);
  tft.setTextColor(TFT_GREENYELLOW, TFT_BLACK);
  tft.drawCentreString("今日 " + String(doneCount()) + "/" + String(itemCount), 120, 84, 6);
  tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
  tft.drawCentreString("连续 " + String(streak) + " 天", 120, 140, 2);
  tft.drawCentreString("转动选项目", 120, 178, 2);
  drawRing();
}

void drawSelect() {
  tft.fillScreen(TFT_BLACK);
  Item &it = items[cursor];
  tft.setTextColor(it.done ? TFT_DARKGREY : TFT_WHITE, TFT_BLACK);
  tft.drawCentreString(it.name, 120, 60, 6);
  tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
  tft.drawCentreString(it.done ? "已完成 " + String(it.minutes) + " 分钟" : "未完成", 120, 110, 2);
  tft.drawCentreString(String(cursor + 1) + " / " + String(itemCount), 120, 150, 2);
  tft.drawCentreString("按下开始", 120, 182, 2);
}

void drawTimer() {
  uint32_t ms = accumMs + (mode == RUN ? millis() - runStartMs : 0);
  uint32_t sec = ms / 1000;
  char buf[16];
  snprintf(buf, sizeof(buf), "%02lu:%02lu", (unsigned long)(sec / 60), (unsigned long)(sec % 60));
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawCentreString(buf, 120, 86, 7);
  tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
  tft.drawCentreString(items[cursor].name, 120, 150, 2);
  // 进度环：按 25 分钟满格，只是视觉参考
  int deg = (int)((sec * 360UL) / (RING_REF_MIN * 60UL)) % 360;
  tft.drawArc(120, 120, 116, 108, 0, deg, TFT_ORANGE, TFT_BLACK, false);
  tft.drawCentreString(mode == PAUSE ? "已暂停" : "转动=暂停 按键=完成", 120, 182, 2);
}

void drawDone(int minutes, bool ok, int queued) {
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_GREEN, TFT_BLACK);
  tft.drawCentreString(items[cursor].name, 120, 40, 4);
  tft.drawCentreString(String(minutes) + " 分钟 ✓", 120, 92, 6);
  tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
  tft.drawCentreString(ok ? "已记入成长档案" : "离线排队 " + String(queued) + " 条", 120, 150, 2);
  tft.drawCentreString("连续 " + String(streak) + " 天", 120, 180, 2);
  drawRing();
}

// ---------- 配网 ----------
void runSetupPortal() {
  WiFi.mode(WIFI_AP);
  WiFi.softAP("GB-Clock");
  portal.on("/", []() {
    portal.send(200, "text/html; charset=utf-8",
      "<meta name=viewport content='width=device-width'>"
      "<h3>GrowBuddy 打卡钟</h3><form method=post action=/save>"
      "WiFi<input name=s><br>密码<input name=p><br>"
      "电脑 IP<input name=h><br>端口<input name=o value=8787><br>"
      "配对码<input name=c maxlength=6><br><button>保存重启</button></form>");
  });
  portal.on("/save", HTTP_POST, []() {
    prefs.begin("gbcfg", false);
    prefs.putString("ssid", portal.arg("s"));
    prefs.putString("pass", portal.arg("p"));
    prefs.putString("host", portal.arg("h"));
    prefs.putString("port", portal.arg("o"));
    prefs.putString("code", portal.arg("c"));
    prefs.end();
    portal.send(200, "text/plain; charset=utf-8", "已保存，重启中");
    delay(700);
    ESP.restart();
  });
  portal.begin();
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawCentreString("配网中", 120, 80, 4);
  tft.drawCentreString("连接 GB-Clock", 120, 130, 2);
  tft.drawCentreString("打开 192.168.4.1", 120, 155, 2);
  while (true) portal.handleClient();
}

// ---------- 初始化 ----------
void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZ, OUTPUT);
  pinMode(PIN_BTN_DONE, INPUT_PULLUP);
  pinMode(PIN_ENC_SW, INPUT_PULLUP);
  pinMode(PIN_ENC_A, INPUT_PULLUP);
  pinMode(PIN_ENC_B, INPUT_PULLUP);

  tft.init();
  tft.setRotation(0);
  tft.fillScreen(TFT_BLACK);

  ring.begin();
  ring.setBrightness(60);
  ring.clear();
  ring.show();

  Wire.begin(8, 9);
  if (!rtc.begin()) {
    // 没接 RTC 也能跑，但「今天」的边界只能靠 WiFi 对时
    Serial.println("DS3231 未响应");
  }
  if (rtc.lostPower()) rtc.adjust(DateTime(F(__DATE__), F(__TIME__)));

  loadConfig();
  queueLoad();
  if (!cfg.ssid.length()) runSetupPortal();

  WiFi.mode(WIFI_STA);
  WiFi.begin(cfg.ssid.c_str(), cfg.pass.c_str());
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(300);

  if (!cfg.token.length()) doPair();
  if (!fetchState()) {
    tft.fillScreen(TFT_BLACK);
    tft.setTextColor(TFT_ORANGE, TFT_BLACK);
    tft.drawCentreString("未取到清单", 120, 90, 4);
    tft.drawCentreString("检查电脑端家庭桥", 120, 140, 2);
    delay(2500);
  }
  flushQueue();
  mode = IDLE;
  drawIdle();
  encPrev = (digitalRead(PIN_ENC_A) << 1) | digitalRead(PIN_ENC_B);
}

// ---------- 主循环 ----------
uint32_t lastState = 0;
uint32_t lastDraw = 0;
uint32_t lastEnc = 0;

void loop() {
  // 每 60 秒同步清单（顺带刷新 lastSeen，不必再单独 /ping）
  if (millis() - lastState > 60000) {
    lastState = millis();
    fetchState();
    flushQueue();
    if (mode == IDLE) drawIdle();
  }

  // 编码器：1ms 采样 + 正交解码，识别真实档位
  if (millis() - lastEnc >= 1) {
    lastEnc = millis();
    uint8_t a = digitalRead(PIN_ENC_A), b = digitalRead(PIN_ENC_B);
    uint8_t cur = (a << 1) | b;
    if ((encPrev & 0x3) == 0x3 && (cur & 0x3) == 0x0) {
      // 逆行；正行为 0->3，按实际接线方向二选一
      if (mode == SELECT) {
        cursor = (cursor - 1 + itemCount) % itemCount;
        drawSelect();
      } else if (mode == RUN) {
        accumMs += millis() - runStartMs;
        mode = PAUSE; drawTimer();
      } else if (mode == PAUSE) {
        runStartMs = millis();
        mode = RUN; drawTimer();
      }
    } else if ((encPrev & 0x3) == 0x0 && (cur & 0x3) == 0x3) {
      if (mode == IDLE) { mode = SELECT; drawSelect(); }
      else if (mode == SELECT) {
        cursor = (cursor + 1) % itemCount; drawSelect();
      } else if (mode == RUN) {
        accumMs += millis() - runStartMs; mode = PAUSE; drawTimer();
      } else if (mode == PAUSE) {
        runStartMs = millis(); mode = RUN; drawTimer();
      }
    }
    encPrev = cur;
  }

  // 编码器按压：进入计时
  if (mode != RUN && digitalRead(PIN_ENC_SW) == LOW) {
    delay(30);
    if (digitalRead(PIN_ENC_SW) == LOW) {
      if (mode == IDLE) { mode = SELECT; drawSelect(); }
      else if (mode == SELECT) {
        runStartMs = millis(); accumMs = 0; mode = RUN; beep(40); drawTimer();
      }
      while (digitalRead(PIN_ENC_SW) == LOW) delay(10);
    }
  }

  // 完成键：结束并打卡
  if (mode == RUN && digitalRead(PIN_BTN_DONE) == LOW) {
    delay(30);
    if (digitalRead(PIN_BTN_DONE) == LOW) {
      accumMs += millis() - runStartMs;
      uint32_t sec = accumMs / 1000;
      int minutes = (sec + 30) / 60;  // 就近取整
      accumMs = 0;
      if (minutes < MIN_MINUTES) {
        mode = IDLE;
        tft.fillScreen(TFT_BLACK);
        tft.setTextColor(TFT_ORANGE, TFT_BLACK);
        tft.drawCentreString("太短了", 120, 85, 4);
        tft.drawCentreString("再来一次吧", 120, 140, 2);
        delay(1500);
        drawIdle();
      } else {
        if (minutes > MAX_MINUTES) minutes = MAX_MINUTES;
        beep(30); delay(60); beep(30);
        String body = buildEvent(minutes);
        bool ok = postEvent(body);
        if (!ok) queuePush(body);
        // 本地乐观更新，真实值以下一次 /state 为准
        items[cursor].done = true;
        items[cursor].minutes += minutes;
        mode = DONE;
        drawDone(minutes, ok, qCount);
        delay(2200);
        mode = IDLE;
        drawIdle();
      }
      while (digitalRead(PIN_BTN_DONE) == LOW) delay(10);
    }
  }

  // 计时界面每秒重画
  if (mode == RUN && millis() - lastDraw > 1000) {
    lastDraw = millis();
    drawTimer();
  }

  // 长按完成键 3 秒 = 重新配网
  if (mode == IDLE && digitalRead(PIN_BTN_DONE) == LOW) {
    uint32_t t0 = millis();
    while (digitalRead(PIN_BTN_DONE) == LOW && millis() - t0 < 5000) delay(20);
    if (millis() - t0 >= 3000) {
      prefs.begin("gbcfg", false);
      prefs.remove("token"); prefs.remove("ssid"); prefs.end();
      ESP.restart();
    }
  }
  delay(20);
}
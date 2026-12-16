/*
 * gb-checkin.ino — GrowBuddy 家庭桥打卡台 B 档固件骨架
 *
 * 状态：草稿，未上机、未编译验证。接口契约按 docs/hardware-checkin.md 与
 *       src/main/homebridge/{server,events}.ts 的真实校验规则写，硬件时序与库行为需实测。
 *
 * 依赖库（Library Manager）：
 *   - GxEPD2            2.9" 墨水屏 GxEPD2_290_T94
 *   - Adafruit PN532    I2C 模式，两个拨码拨 ON
 *   - ArduinoJson       7.x（配置与离线队列用）
 * 板卡：ESP32-S3-WROOM-1（Arduino-ESP32 3.x，USB-OTG 直接烧录）
 *
 * 接线见文档 GPIO 表：EPD(4/5/6/7/11/12) I2C(8/9) PN532_IRQ(10)
 *                    WS2812(21) BUZ(47) KEY_OK(15) KEY_NEXT(16) VBAT(1)
 */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_PN532.h>
#include <GxEPD2_BW.h>
#include <ArduinoJson.h>

// ---------- 引脚 ----------
#define PIN_EPD_BUSY 4
#define PIN_EPD_RST  5
#define PIN_EPD_DC   6
#define PIN_EPD_CS   7
#define PIN_EPD_MOSI 11
#define PIN_EPD_SCK  12
#define PIN_I2C_SDA  8
#define PIN_I2C_SCL  9
#define PIN_PN532_IRQ 10
#define PIN_PN532_RST 18
#define PIN_LED      21
#define PIN_BUZ      47
#define PIN_KEY_OK   15
#define PIN_KEY_NEXT 16
#define PIN_VBAT     1

GxEPD2_BW<GxEPD2_290_T94, GxEPD2_290_T94::HEIGHT>
  display(GxEPD2_290_T94(PIN_EPD_CS, PIN_EPD_DC, PIN_EPD_RST, PIN_EPD_BUSY));
Adafruit_PN532 nfc(PIN_PN532_IRQ, PIN_PN532_RST);
Preferences prefs;
WebServer setupPortal(80);

// ---------- 配置 ----------
struct Config {
  String ssid, pass, host, deviceId, token, activityId;
  uint16_t port = 8787;
  String pairCode;
} cfg;

const char *FW_VERSION = "0.1.0-draft";

// ---------- 离线队列（最多 20 条，NVS 持久化） ----------
const int QUEUE_MAX = 20;
String queueLines[QUEUE_MAX];
int queueCount = 0;

void queueLoad() {
  prefs.begin("gbq", true);
  String blob = prefs.getString("q", "");
  prefs.end();
  queueCount = 0;
  int start = 0;
  while (start < (int)blob.length() && queueCount < QUEUE_MAX) {
    int nl = blob.indexOf('\n', start);
    if (nl < 0) nl = blob.length();
    String line = blob.substring(start, nl);
    if (line.length()) queueLines[queueCount++] = line;
    start = nl + 1;
  }
}

void queueSave() {
  String blob;
  for (int i = 0; i < queueCount; i++) {
    blob += queueLines[i];
    blob += '\n';
  }
  prefs.begin("gbq", false);
  prefs.putString("q", blob);
  prefs.end();
}

void queuePush(const String &payload) {
  if (queueCount >= QUEUE_MAX) {  // 满了丢最旧，宁可少记也不撑爆 NVS
    for (int i = 1; i < QUEUE_MAX; i++) queueLines[i - 1] = queueLines[i];
    queueCount = QUEUE_MAX - 1;
  }
  queueLines[queueCount++] = payload;
  queueSave();
}

// ---------- HTTP ----------
bool httpJson(const char *method, const String &path, const String &body, String &resp) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  String url = "http://" + cfg.host + ":" + String(cfg.port) + path;
  if (!http.begin(url)) return false;
  http.setTimeout(3000);
  http.addHeader("Content-Type", "application/json");
  if (cfg.token.length()) http.addHeader("X-Device-Token", cfg.token);
  int code = (strcmp(method, "GET") == 0) ? http.GET() : http.POST(body);
  resp = http.getString();
  http.end();
  // 409 = 事件已存在（重传），按成功处理
  return code == 200 || code == 409;
}

bool doPair() {
  String body = "{\"code\":\"" + cfg.pairCode + "\",\"deviceId\":\"" + cfg.deviceId +
                "\",\"name\":\"门口打卡台\",\"caps\":[\"checkin\",\"display\"]}";
  String resp;
  if (!httpJson("POST", "/pair", body, resp)) return false;
  JsonDocument doc;
  if (deserializeJson(doc, resp)) return false;
  cfg.token = doc["token"] | "";
  if (!cfg.token.length()) return false;
  prefs.begin("gbcfg", false);
  prefs.putString("token", cfg.token);
  prefs.end();
  return true;
}

// 事件：id 只允许 [A-Za-z0-9_.:-]，时间戳必须与电脑相差 5 分钟内
String buildCheckin(const String &uid) {
  struct tm t;
  if (!getLocalTime(&t, 100)) return "";
  char at[32];
  strftime(at, sizeof(at), "%Y-%m-%dT%H:%M:%S+08:00", &t);
  static uint32_t seq = 0;
  char id[48];
  snprintf(id, sizeof(id), "evt-%s-%03lu", "esp32", (unsigned long)(++seq));
  String s = "{\"id\":\"" + String(id) + "\",\"type\":\"checkin\",\"at\":\"" + at +
             "\",\"payload\":{\"uid\":\"" + uid + "\"";
  if (cfg.activityId.length()) s += ",\"activityId\":\"" + cfg.activityId + "\"";
  s += "}}";
  return s;
}

void flushQueue() {
  while (queueCount > 0) {
    String resp;
    if (!httpJson("POST", "/event", queueLines[0], resp)) return;
    for (int i = 1; i < queueCount; i++) queueLines[i - 1] = queueLines[i];
    queueCount--;
    queueSave();
  }
}

// ---------- 显示 ----------
void showText(const String &title, const String &line, const String &foot) {
  display.setFullWindow();
  display.firstPage();
  do {
    display.fillScreen(GxEPD_WHITE);
    display.setTextColor(GxEPD_BLACK);
    display.setCursor(8, 18);
    display.setTextSize(2);
    display.print(title);
    display.setCursor(8, 60);
    display.setTextSize(1);
    display.print(line);
    display.setCursor(8, 110);
    display.setTextSize(1);
    display.print(foot);
  } while (display.nextPage());
}

// ---------- 配网（首次上电） ----------
volatile bool paired = false;

void setupPortal() {
  WiFi.mode(WIFI_AP);
  WiFi.softAP("GB-Setup");
  setupPortal.on("/", []() {
    setupPortal.send(200, "text/html; charset=utf-8",
      "<meta name=viewport content='width=device-width'>"
      "<h3>GrowBuddy 打卡台</h3><form method=post action=/save>"
      "WiFi<input name=s><br>密码<input name=p><br>"
      "电脑 IP<input name=h placeholder=192.168.1.10><br>"
      "端口<input name=o value=8787><br>"
      "配对码<input name=c maxlength=6><br>"
      "活动 ID<input name=a placeholder=reading（可空）><br>"
      "<button>保存并重启</button></form>");
  });
  setupPortal.on("/save", HTTP_POST, []() {
    prefs.begin("gbcfg", false);
    prefs.putString("ssid", setupPortal.arg("s"));
    prefs.putString("pass", setupPortal.arg("p"));
    prefs.putString("host", setupPortal.arg("h"));
    prefs.putString("port", setupPortal.arg("o"));
    prefs.putString("code", setupPortal.arg("c"));
    prefs.putString("act",  setupPortal.arg("a"));
    prefs.end();
    setupPortal.send(200, "text/plain; charset=utf-8", "已保存，正在重启");
    delay(800);
    ESP.restart();
  });
  setupPortal.begin();
  showText("配网中", "手机连 GB-Setup", "浏览器打开 192.168.4.1");
  while (true) setupPortal.handleClient();  // 直到保存重启
}

// ---------- 主流程 ----------
void loadConfig() {
  prefs.begin("gbcfg", true);
  cfg.ssid = prefs.getString("ssid", "");
  cfg.pass = prefs.getString("pass", "");
  cfg.host = prefs.getString("host", "");
  cfg.port = prefs.getUShort("port", 8787);
  cfg.pairCode = prefs.getString("code", "");
  cfg.activityId = prefs.getString("act", "");
  cfg.token = prefs.getString("token", "");
  prefs.end();
  uint8_t mac[6];
  WiFi.macAddress(mac);
  char buf[24];
  snprintf(buf, sizeof(buf), "gb-desk-%02x%02x%02x", mac[3], mac[4], mac[5]);
  cfg.deviceId = buf;
}

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(cfg.ssid.c_str(), cfg.pass.c_str());
  showText("连接中", cfg.ssid, "GrowBuddy 打卡台 v" FW_VERSION);
  for (int i = 0; i < 60 && WiFi.status() != WL_CONNECTED; i++) delay(500);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZ, OUTPUT);
  pinMode(PIN_KEY_OK, INPUT_PULLUP);
  pinMode(PIN_KEY_NEXT, INPUT_PULLUP);

  display.init(115200, true, 2, false);
  display.setRotation(0);

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  loadConfig();
  queueLoad();

  if (!cfg.ssid.length()) setupPortal();   // 没有配置就进配网

  connectWifi();
  if (WiFi.status() != WL_CONNECTED) {
    showText("离线", "WiFi 未连上", "长按 OK 重新配网");
  } else {
    configTime(8 * 3600, 0, "ntp.aliyun.com", "cn.pool.ntp.org");
    struct tm t;
    getLocalTime(&t, 5000);
  }

  nfc.begin();
  if (!nfc.getFirmwareVersion()) showText("读卡器", "PN532 未响应", "检查 I2C 接线");
  nfc.SAMConfig();

  if (!cfg.token.length()) {
    if (!doPair()) showText("配对失败", "检查配对码与电脑 IP", "家长中心重新生成配对码");
  } else {
    String resp;
    httpJson("GET", "/ping", "", resp);
  }
  flushQueue();
  showText("就绪", "请刷卡", "连按 NEXT 看今日清单");
}

unsigned long lastPing = 0;
unsigned long lastBuzz = 0;

void loop() {
  // 保活 + 补传，1 分钟一次
  if (millis() - lastPing > 60000) {
    lastPing = millis();
    String resp;
    httpJson("GET", "/ping", "", resp);
    flushQueue();
  }

  // 读卡
  uint8_t uid[7];
  uint8_t len = 0;
  if (nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &len, 100)) {
    char hex[20] = {0};
    for (uint8_t i = 0; i < len; i++) sprintf(hex + i * 2, "%02X", uid[i]);

    // 先给本地反馈，不等网络
    digitalWrite(PIN_BUZ, HIGH); delay(40); digitalWrite(PIN_BUZ, LOW);
    showText("打卡", String("卡号 ") + hex, "正在同步…");

    String body = buildCheckin(String(hex));
    String resp;
    if (body.length() && httpJson("POST", "/event", body, resp)) {
      showText("打卡成功", String("卡号 ") + hex, "已记入成长档案");
    } else {
      queuePush(body);
      showText("待同步", String("卡号 ") + hex, "已排队 " + String(queueCount) + " 条");
    }
    delay(1200);  // 防连刷，同一张卡 1.2 秒内只记一次
  }

  // 长按 OK → 重新配网（清 token）
  if (digitalRead(PIN_KEY_OK) == LOW) {
    unsigned long t0 = millis();
    while (digitalRead(PIN_KEY_OK) == LOW && millis() - t0 < 5000) delay(20);
    if (millis() - t0 >= 3000) {
      prefs.begin("gbcfg", false);
      prefs.remove("token");
      prefs.remove("ssid");
      prefs.end();
      ESP.restart();
    }
  }
  delay(50);
}
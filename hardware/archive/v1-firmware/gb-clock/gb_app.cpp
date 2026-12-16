// gb_app.cpp — 一颗键的状态机：空闲 / 计时 / 暂停 / 结算
#include "gb_app.h"
#include "gb_ui.h"
#include "gb_net.h"
#include "gb_store.h"

#include <Arduino.h>
#include <esp_timer.h>

// ---- 引脚：只用板子引出的空闲脚 ----
#define PIN_KEY      16          // 大键，接 GND，内部上拉
#define GB_HAS_ENCODER 0         // 有 EC11 就改 1；A/B 占用 UART0 的 43/44
#define PIN_ENC_A    43
#define PIN_ENC_B    44

static const uint32_t LONG_PRESS_MS = 1200;
static const uint32_t MIN_SEG_MS     = 60000;   // 单段少于 1 分钟不计
static const uint32_t RESULT_HOLD_MS = 3000;
static const uint32_t SNAP_PERIOD_MS = 45000;

// 活动表：按你家实际 id 改（要和孩子端 activities 里的 id 一致）
static const char *ACTS[3] = {"homework", "reading", "sport"};
static const char *ACT_NAMES[3] = {"做作业", "阅读", "运动"};

static GbMode mode = GB_IDLE;
static uint8_t act = 0;
static uint32_t acc_ms = 0;        // 本段已累计（含之前所有暂停前的时间）
static uint32_t seg_start = 0;     // 当前这一段开始的 millis
static int64_t  seg_epoch0 = 0;    // 开始时的 epoch，用于 note
static uint32_t result_at = 0;
static const char *hint = "";

static TodaySnap snap;
static uint32_t local_added_min = 0;   // 取完快照之后本地又记下的分钟
static uint32_t t_last_snap_call = 0;

// ---- 按键扫描 ----
static bool key_down = false;
static uint32_t key_down_at = 0;
static bool long_fired = false;

#if GB_HAS_ENCODER
static volatile int8_t enc_delta = 0;
static void enc_isr() {
  static uint8_t prev = 0;
  uint8_t cur = (digitalRead(PIN_ENC_A) << 1) | digitalRead(PIN_ENC_B);
  static const int8_t tbl[16] = {0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0};
  enc_delta += tbl[(prev << 2) | cur];
  prev = cur;
}
#endif

static uint32_t seg_elapsed_ms() {
  if (mode == GB_RUNNING) return acc_ms + (millis() - seg_start);
  return acc_ms;
}

static void beep(uint16_t ms) {
  // 官方例程里有蜂鸣器控制（接在 TCA9554 上），把下面换成它给的函数名
  // bsp_beep(ms);
  (void)ms;
}

static void finish() {
  uint32_t total = seg_elapsed_ms();
  mode = GB_RESULT;
  result_at = millis();
  acc_ms = total;                 // 留着给结算页显示

  uint32_t minutes = (total + 30000) / 60000;    // 四舍五入到分钟
  if (total < MIN_SEG_MS) {
    hint = "太短了，这次不算";
    return;
  }

  PendingRec r;
  r.start = seg_epoch0;
  r.minutes = minutes;
  snprintf(r.act, sizeof(r.act), "%s", ACTS[act]);

  if (net_send_checkin(ACTS[act], minutes, seg_epoch0, "")) {
    snap.minutes += minutes;
    local_added_min += minutes;
    hint = "";
  } else {
    store_push(r);
    hint = "先记下，回头补传";
  }
  beep(60);
}

static void on_short_press() {
  switch (mode) {
    case GB_IDLE:
      mode = GB_RUNNING;
      acc_ms = 0;
      seg_start = millis();
      seg_epoch0 = gb_epoch_now();
      hint = "";
      beep(20);
      break;
    case GB_RUNNING:
      acc_ms += millis() - seg_start;
      mode = GB_PAUSED;
      beep(20);
      break;
    case GB_PAUSED:
      seg_start = millis();
      mode = GB_RUNNING;
      beep(20);
      break;
    default:
      break;
  }
}

static void on_long_press() {
  if (mode == GB_RUNNING || mode == GB_PAUSED) finish();
}

static void scan_key() {
  bool down = (digitalRead(PIN_KEY) == LOW);
  uint32_t now = millis();

  if (down && !key_down) {
    key_down = true;
    key_down_at = now;
    long_fired = false;
  } else if (down && key_down) {
    if (!long_fired && now - key_down_at >= LONG_PRESS_MS) {
      long_fired = true;
      on_long_press();
    }
  } else if (!down && key_down) {
    key_down = false;
    if (!long_fired && now - key_down_at >= 40) on_short_press();   // 40ms 去抖
  }
}

void gb_setup() {
  pinMode(PIN_KEY, INPUT_PULLUP);

  store_begin();
  net_begin("你的WiFi名", "你的WiFi密码");   // 改这里，或者后面做配网门户
  ui_init();

#if GB_HAS_ENCODER
  pinMode(PIN_ENC_A, INPUT_PULLUP);
  pinMode(PIN_ENC_B, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_A), enc_isr, CHANGE);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_B), enc_isr, CHANGE);
#endif

  // 开机先取一次快照，屏幕才有「今天 3/6」
  snap = net_snapshot();
}

GbStatus gb_status() {
  GbStatus s;
  s.mode = mode;
  s.seg_ms = seg_elapsed_ms();
  s.today_ms = (snap.minutes + local_added_min) * 60000UL;
  s.done = snap.done;
  s.total = snap.total;
  s.online = net_online();
  s.synced = snap.ok;
  s.paired = net_paired();
  s.pending = store_count();
  s.battery_pct = -1;
  s.hint = hint;
  s.act_name = ACT_NAMES[act];
  return s;
}

void gb_loop() {
  scan_key();

#if GB_HAS_ENCODER
  if (mode == GB_IDLE && abs((int)enc_delta) >= 2) {
    act = (uint8_t)((act + (enc_delta > 0 ? 1 : 2)) % 3);
    enc_delta = 0;
  }
#endif

  net_tick();

  // 只在空闲/结算态刷快照，计时中别让网络干扰
  if ((mode == GB_IDLE || mode == GB_RESULT) && millis() - t_last_snap_call > SNAP_PERIOD_MS) {
    t_last_snap_call = millis();
    TodaySnap n = net_snapshot();
    if (n.ok) snap = n;
  }

  if (mode == GB_RESULT && millis() - result_at > RESULT_HOLD_MS) {
    mode = GB_IDLE;
    acc_ms = 0;
    hint = "";
  }

  ui_render(gb_status());
}

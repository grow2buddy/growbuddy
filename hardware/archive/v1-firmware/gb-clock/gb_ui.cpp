// gb_ui.cpp — 一屏一句话：空闲 / 计时 / 暂停 / 结算
// 依赖官方例程已经初始化好 LVGL 和屏幕，这里只画控件。
#include "gb_ui.h"
#include "gb_net.h"

#include <Arduino.h>
#include <lvgl.h>

#ifndef GB_FONT_BIG
#define GB_FONT_BIG &lv_font_montserrat_48      // lv_conf 里要开 CONFIG_LV_FONT_MONTSERRAT_48
#endif
#define GB_FONT_MID &lv_font_montserrat_20
#define GB_FONT_SML &lv_font_montserrat_14

static lv_obj_t *lbl_top;    // 今天 3/6
static lv_obj_t *lbl_time;   // 23:41
static lv_obj_t *lbl_sub;    // 累计 38 分 · 第 2 段
static lv_obj_t *lbl_flag;   // 右上角：待同步 / 未配对

static uint32_t last_secs = 0xFFFFFFFF;
static int last_state = -1;
static char last_top[32] = {0};
static char last_sub[32] = {0};
static char last_flag[24] = {0};

void ui_init() {
  lv_obj_t *scr = lv_scr_act();
  lv_obj_set_style_bg_color(scr, lv_color_hex(0x0E1116), 0);
  lv_obj_set_style_bg_opa(scr, LV_OPA_COVER, 0);
  lv_obj_clear_flag(scr, LV_OBJ_FLAG_SCROLLABLE);

  lbl_top = lv_label_create(scr);
  lv_obj_set_style_text_font(lbl_top, GB_FONT_SML, 0);
  lv_obj_set_style_text_color(lbl_top, lv_color_hex(0x8B94A3), 0);
  lv_obj_align(lbl_top, LV_ALIGN_TOP_LEFT, 16, 14);

  lbl_flag = lv_label_create(scr);
  lv_obj_set_style_text_font(lbl_flag, GB_FONT_SML, 0);
  lv_obj_set_style_text_color(lbl_flag, lv_color_hex(0x8B94A3), 0);
  lv_obj_align(lbl_flag, LV_ALIGN_TOP_RIGHT, -16, 14);

  lbl_time = lv_label_create(scr);
  lv_obj_set_style_text_font(lbl_time, GB_FONT_BIG, 0);
  lv_obj_set_style_text_color(lbl_time, lv_color_hex(0xF2F5F9), 0);
  lv_obj_align(lbl_time, LV_ALIGN_CENTER, 0, -18);

  lbl_sub = lv_label_create(scr);
  lv_obj_set_style_text_font(lbl_sub, GB_FONT_MID, 0);
  lv_obj_set_style_text_color(lbl_sub, lv_color_hex(0x6C7686), 0);
  lv_obj_align(lbl_sub, LV_ALIGN_CENTER, 0, 52);

  ui_render(GbStatus{GB_IDLE, 0, 0, 0, 0, false, false, false, 0, -1, "", "做作业"});
}

static void set_text_cached(lv_obj_t *lbl, char *cache, size_t n, const char *txt) {
  if (strncmp(cache, txt, n) == 0) return;
  strncpy(cache, txt, n - 1);
  cache[n - 1] = 0;
  lv_label_set_text(lbl, txt);
}

void ui_render(const GbStatus &s) {
  char buf[40];

  // 顶部：今天 3/6
  if (s.synced) snprintf(buf, sizeof(buf), "今天 %u/%u", s.done, s.total);
  else snprintf(buf, sizeof(buf), "还没连上电脑");
  set_text_cached(lbl_top, last_top, sizeof(last_top), buf);

  // 右上角：未配对 > 待同步 > 空
  if (s.pending > 0) snprintf(buf, sizeof(buf), "待同步 %u", s.pending);
  else if (!s.online) snprintf(buf, sizeof(buf), "离线");
  else snprintf(buf, sizeof(buf), "");
  set_text_cached(lbl_flag, last_flag, sizeof(last_flag), buf);

  // 中间大数字
  uint32_t secs = s.seg_ms / 1000;
  if (secs != last_secs || (int)s.mode != last_state) {
    last_secs = secs;
    last_state = (int)s.mode;
    if (s.mode == GB_IDLE) {
      lv_label_set_text(lbl_time, "");
    } else if (s.mode == GB_RESULT) {
      snprintf(buf, sizeof(buf), "%u 分", (unsigned)((s.seg_ms + 30000) / 60000));
      lv_label_set_text(lbl_time, buf);
    } else {
      snprintf(buf, sizeof(buf), "%02u:%02u", (unsigned)(secs / 60), (unsigned)(secs % 60));
      lv_label_set_text(lbl_time, buf);
    }
    lv_obj_set_style_text_color(lbl_time,
        s.mode == GB_PAUSED ? lv_color_hex(0x5A6270) : lv_color_hex(0xF2F5F9), 0);
  }

  // 下面一行：动作提示
  const char *sub;
  switch (s.mode) {
    case GB_IDLE:
      sub = s.hint[0] ? s.hint : "按一下 开始";
      break;
    case GB_RUNNING:
      sub = "按一下暂停 · 长按结束";
      break;
    case GB_PAUSED:
      sub = "已暂停 · 按一下继续";
      break;
    default:
      sub = s.hint[0] ? s.hint : "记下了";
      break;
  }
  set_text_cached(lbl_sub, last_sub, sizeof(last_sub), sub);

  // 背光：20 点后降到 20%，别晃眼睛
  // 官方例程里背光在 TCA9554 上，把这里换成它给的函数：
  // int64_t now = gb_epoch_now();
  // bsp_set_backlight((now && ((now + 8*3600) % 86400) / 3600 >= 20) ? 20 : 80);
}

void ui_show_pair_code(const char *code, const char *ssid) {
  char buf[48];
  lv_label_set_text(lbl_time, code);
  snprintf(buf, sizeof(buf), "在电脑上添加设备 · %s", ssid);
  lv_label_set_text(lbl_sub, buf);
  lv_label_set_text(lbl_top, "等待配对");
  last_secs = 0xFFFFFFFF;   // 强制下一帧重画
}

void ui_toast(const char *msg, uint32_t) {
  lv_label_set_text(lbl_sub, msg);
  strncpy(last_sub, msg, sizeof(last_sub) - 1);
}

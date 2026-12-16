#include "gb_ui.h"
#include "gb_photo.h"
#include <stdio.h>
#include <string.h>
#include "bsp/esp-bsp.h"

LV_FONT_DECLARE(gb_font_16);
LV_FONT_DECLARE(gb_font_20);

static lv_obj_t* l_kid;         /* 左上角：当前孩子（长按切换） */
static lv_obj_t* l_clock;
static lv_obj_t* l_status;
static lv_obj_t* l_today_hdr;
static lv_obj_t* l_today_num;
static lv_obj_t* l_today_unit;
static lv_obj_t* l_state;
static lv_obj_t* l_seg;
static lv_obj_t* l_msg;
static lv_obj_t* l_hint;
static lv_obj_t* l_env;         /* 本段那一行右侧：室温/湿度 */

static lv_obj_t* btn_main;      /* 开始 / 暂停 / 继续 */
static lv_obj_t* btn_done;      /* 结束 */
static lv_obj_t* l_btn_main;
static lv_obj_t* l_btn_done;

static GbUiActionFn s_actionCb = nullptr;

/* 阅读页：单独一层白底容器，显示时盖住整个主界面 */
static lv_obj_t* rd_root = nullptr;
static lv_obj_t* l_rdTitle = nullptr;
static lv_obj_t* l_rdPage = nullptr;
static lv_obj_t* l_rdBody = nullptr;

/* 照片页：同样单独一层，整块盖住主界面 */
static lv_obj_t* ph_root = nullptr;
static lv_obj_t* l_phTop = nullptr;
static lv_obj_t* img_photo = nullptr;

void gb_ui_set_action_cb(GbUiActionFn fn) { s_actionCb = fn; }

static void set_text(lv_obj_t* obj, const char* s)
{
    if (!obj) return;
    const char* cur = lv_label_get_text(obj);
    if (cur && strcmp(cur, s) == 0) return;   /* 文本没变就不碰，避免整屏重刷 */
    lv_label_set_text(obj, s);
}

static lv_obj_t* make_label(lv_obj_t* parent, int x, int y, int w, const lv_font_t* font)
{
    lv_obj_t* l = lv_label_create(parent);
    lv_obj_set_pos(l, x, y);
    lv_obj_set_width(l, w);
    lv_obj_set_style_text_font(l, font, 0);
    lv_obj_set_style_text_color(l, lv_color_black(), 0);
    lv_label_set_long_mode(l, LV_LABEL_LONG_CLIP);
    lv_label_set_text(l, "");
    return l;
}

static void on_btn(lv_event_t* e)
{
    int code = (int)(intptr_t)lv_event_get_user_data(e);
    if (s_actionCb) s_actionCb(code);
}

/* 单色屏 + 整屏重刷：按钮白底黑框，按下不变色，避免每次触摸都整屏闪一下 */
static lv_obj_t* make_button(lv_obj_t* parent, int x, int y, int w, int h,
                             const char* text, int code, lv_obj_t** out_label)
{
    lv_obj_t* b = lv_obj_create(parent);
    lv_obj_remove_style_all(b);
    lv_obj_set_pos(b, x, y);
    lv_obj_set_size(b, w, h);
    lv_obj_set_style_bg_color(b, lv_color_white(), 0);
    lv_obj_set_style_bg_opa(b, LV_OPA_COVER, 0);
    lv_obj_set_style_border_color(b, lv_color_black(), 0);
    lv_obj_set_style_border_width(b, 2, 0);
    lv_obj_set_style_border_width(b, 2, (lv_state_t)LV_STATE_PRESSED);
    lv_obj_set_style_bg_color(b, lv_color_white(), (lv_state_t)LV_STATE_PRESSED);
    lv_obj_set_style_radius(b, 8, 0);
    lv_obj_set_style_pad_all(b, 0, 0);
    lv_obj_clear_flag(b, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_add_flag(b, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(b, on_btn, LV_EVENT_CLICKED, (void*)(intptr_t)code);

    lv_obj_t* l = lv_label_create(b);
    lv_obj_set_style_text_font(l, &gb_font_20, 0);
    lv_obj_set_style_text_color(l, lv_color_black(), 0);
    lv_label_set_text(l, text);
    lv_obj_center(l);
    if (out_label) *out_label = l;
    return b;
}

void gb_ui_begin()
{
    lv_obj_t* scr = lv_screen_active();

    /* 第一行：孩子名（可长按切换）+ 时间 + 连接/电量 */
    l_kid = make_label(scr, 16, 6, 132, &gb_font_20);
    lv_obj_add_flag(l_kid, LV_OBJ_FLAG_CLICKABLE);
    /* LVGL 9 里长按时长是 per-indev 的，板子只有一个 CST836U，改全局没副作用 */
    lv_indev_t* indev = bsp_display_get_input_dev();
    if (indev) lv_indev_set_long_press_time(indev, 700);
    lv_obj_add_event_cb(l_kid, on_btn, LV_EVENT_LONG_PRESSED, (void*)(intptr_t)GB_ACT_SWITCH_KID);

    l_clock = make_label(scr, 152, 2, 96, &lv_font_montserrat_24);

    l_status = make_label(scr, 250, 8, 134, &gb_font_16);
    lv_obj_set_style_text_align(l_status, LV_TEXT_ALIGN_RIGHT, 0);

    /* 今日累计 */
    l_today_hdr = make_label(scr, 16, 44, 60, &gb_font_16);
    lv_label_set_text(l_today_hdr, "今日");

    l_today_num = make_label(scr, 16, 60, 150, &lv_font_montserrat_48);
    lv_label_set_text(l_today_num, "0");

    l_today_unit = make_label(scr, 150, 78, 60, &gb_font_20);
    lv_label_set_text(l_today_unit, "分钟");

    l_state = make_label(scr, 230, 70, 154, &gb_font_20);
    lv_obj_set_style_text_align(l_state, LV_TEXT_ALIGN_RIGHT, 0);

    /* 分隔线 */
    lv_obj_t* line = lv_obj_create(scr);
    lv_obj_remove_style_all(line);
    lv_obj_set_pos(line, 16, 112);
    lv_obj_set_size(line, 368, 2);
    lv_obj_set_style_bg_color(line, lv_color_black(), 0);
    lv_obj_set_style_bg_opa(line, LV_OPA_COVER, 0);
    lv_obj_remove_flag(line, (lv_obj_flag_t)(LV_OBJ_FLAG_CLICKABLE | LV_OBJ_FLAG_SCROLLABLE));

    /* 本段 */
    l_seg = make_label(scr, 16, 118, 368, &gb_font_20);

    l_msg = make_label(scr, 16, 146, 368, &gb_font_16);

    /* 本段那行右侧的室温（SHTC3），读不到就留空 */
    l_env = make_label(scr, 250, 120, 134, &gb_font_16);
    lv_obj_set_style_text_align(l_env, LV_TEXT_ALIGN_RIGHT, 0);

    /* 触摸按钮：左=开始/暂停/继续，右=结束 */
    btn_main = make_button(scr, 16, 172, 176, 58, "开始", GB_ACT_TOGGLE, &l_btn_main);
    btn_done = make_button(scr, 208, 172, 176, 58, "结束", GB_ACT_FINISH, &l_btn_done);

    /* 底部说明：固定单行。用 WRAP 时只要文案变长就会折成两行压到下面的「读书」上 */
    l_hint = make_label(scr, 16, 236, 368, &gb_font_16);
    lv_label_set_long_mode(l_hint, LV_LABEL_LONG_CLIP);

    /* 底部两个入口：读书 / 照片 */
    make_button(scr, 16, 258, 180, 34, "读书", GB_ACT_READ_OPEN, nullptr);
    make_button(scr, 204, 258, 180, 34, "照片", GB_ACT_PHOTO_OPEN, nullptr);

    /* ---------------- 阅读层 ---------------- */
    rd_root = lv_obj_create(scr);
    lv_obj_remove_style_all(rd_root);
    lv_obj_set_pos(rd_root, 0, 0);
    lv_obj_set_size(rd_root, 400, 300);
    lv_obj_set_style_bg_color(rd_root, lv_color_white(), 0);
    lv_obj_set_style_bg_opa(rd_root, LV_OPA_COVER, 0);
    lv_obj_clear_flag(rd_root, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_add_flag(rd_root, LV_OBJ_FLAG_HIDDEN);

    l_rdTitle = make_label(rd_root, 14, 6, 296, &gb_font_20);
    l_rdPage  = make_label(rd_root, 316, 9, 74, &gb_font_16);
    lv_obj_set_style_text_align(l_rdPage, LV_TEXT_ALIGN_RIGHT, 0);

    /* 页头分隔线：沿用出厂 rlcd_ui 的「页头 + 细线 + 内容」分栏 */
    lv_obj_t* rdline = lv_obj_create(rd_root);
    lv_obj_remove_style_all(rdline);
    lv_obj_set_pos(rdline, 14, 32);
    lv_obj_set_size(rdline, 372, 2);
    lv_obj_set_style_bg_color(rdline, lv_color_black(), 0);
    lv_obj_set_style_bg_opa(rdline, LV_OPA_COVER, 0);
    lv_obj_remove_flag(rdline, (lv_obj_flag_t)(LV_OBJ_FLAG_CLICKABLE | LV_OBJ_FLAG_SCROLLABLE));

    l_rdBody = make_label(rd_root, 14, 40, 372, &gb_font_16);
    lv_label_set_long_mode(l_rdBody, LV_LABEL_LONG_WRAP);
    lv_obj_set_style_text_line_space(l_rdBody, 3, 0);   /* 17 + 3 = 20px/行，10 行正好 200 */

    make_button(rd_root, 14, 250, 90, 40, "上一页", GB_ACT_READ_PREV, nullptr);
    make_button(rd_root, 110, 250, 90, 40, "下一页", GB_ACT_READ_NEXT, nullptr);
    make_button(rd_root, 206, 250, 90, 40, "读完", GB_ACT_READ_DONE, nullptr);
    make_button(rd_root, 302, 250, 90, 40, "返回", GB_ACT_READ_EXIT, nullptr);

    /* ---------------- 照片层 ---------------- */
    ph_root = lv_obj_create(scr);
    lv_obj_remove_style_all(ph_root);
    lv_obj_set_pos(ph_root, 0, 0);
    lv_obj_set_size(ph_root, 400, 300);
    lv_obj_set_style_bg_color(ph_root, lv_color_white(), 0);
    lv_obj_set_style_bg_opa(ph_root, LV_OPA_COVER, 0);
    lv_obj_clear_flag(ph_root, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_add_flag(ph_root, LV_OBJ_FLAG_HIDDEN);

    l_phTop = make_label(ph_root, 8, 4, 384, &gb_font_16);

    img_photo = lv_image_create(ph_root);
    lv_obj_set_pos(img_photo, 8, 28);
    lv_obj_set_size(img_photo, GB_PHOTO_W, GB_PHOTO_H);

    make_button(ph_root, 8, 266, 110, 28, "上一张", GB_ACT_PHOTO_PREV, nullptr);
    make_button(ph_root, 126, 266, 110, 28, "下一张", GB_ACT_PHOTO_NEXT, nullptr);
    make_button(ph_root, 244, 266, 148, 28, "返回", GB_ACT_PHOTO_EXIT, nullptr);
}

void gb_ui_read_show(const char* title, const char* body, int page, int total)
{
    char buf[16];
    /* 这里是从主循环（不是 LVGL 任务）调的，必须自己拿锁，否则会和 LVGL 抢对象 */
    if (!bsp_display_lock(500)) return;
    set_text(l_rdTitle, title ? title : "");
    snprintf(buf, sizeof(buf), "%d/%d", page < 1 ? 1 : page, total < 1 ? 1 : total);
    set_text(l_rdPage, buf);
    set_text(l_rdBody, body ? body : "");
    lv_obj_clear_flag(rd_root, LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(rd_root);
    lv_refr_now(NULL);          /* 翻页立即上屏，不等 LVGL 任务 tick */
    bsp_display_unlock();
}

void gb_ui_read_hide()
{
    if (!bsp_display_lock(500)) return;
    lv_obj_add_flag(rd_root, LV_OBJ_FLAG_HIDDEN);
    lv_refr_now(NULL);
    bsp_display_unlock();
}

void gb_ui_photo_show(const lv_image_dsc_t* dsc, int idx, int total, const char* name)
{
    char buf[64];
    if (!bsp_display_lock(500)) return;
    snprintf(buf, sizeof(buf), "%d/%d  %s", idx, total, name ? name : "");
    set_text(l_phTop, buf);
    lv_image_set_src(img_photo, (const void*)dsc);
    lv_obj_clear_flag(ph_root, LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(ph_root);
    lv_refr_now(NULL);
    bsp_display_unlock();
}

void gb_ui_photo_hide()
{
    if (!bsp_display_lock(500)) return;
    lv_obj_add_flag(ph_root, LV_OBJ_FLAG_HIDDEN);
    lv_refr_now(NULL);
    bsp_display_unlock();
}

bool gb_ui_photo_visible()
{
    return ph_root && !lv_obj_has_flag(ph_root, LV_OBJ_FLAG_HIDDEN);
}

void gb_ui_render(const GbView& v)
{
    char buf[96];

    set_text(l_kid, (v.kid && v.kid[0]) ? v.kid : "未选择");
    set_text(l_clock, v.clock ? v.clock : "--:--");

    /* 右上角：配对状态 + 电量 + 待同步 */
    char left[16];
    if (v.link == GB_LINK_PAIRED)      strcpy(left, "已连接");
    else if (v.link == GB_LINK_PROV)   strcpy(left, "配网");
    else if (v.link == GB_LINK_WIFI)   strcpy(left, "未配对");
    else                               strcpy(left, "离线");

    if (v.batt >= 0) snprintf(buf, sizeof(buf), "%s %d%%", left, v.batt);
    else             snprintf(buf, sizeof(buf), "%s --", left);
    set_text(l_status, buf);

    snprintf(buf, sizeof(buf), "%u", (unsigned)v.todayMin);
    set_text(l_today_num, buf);

    /* 状态文案 */
    const char* state = "准备";
    if (v.state) {
        if (strcmp(v.state, "RUN") == 0)        state = "计时中";
        else if (strcmp(v.state, "PAUSE") == 0) state = "已暂停";
        else if (strcmp(v.state, "DONE") == 0)  state = "完成";
        else if (strcmp(v.state, "PROV") == 0)  state = "配网中";
    }
    set_text(l_state, state);

    if (v.segText)          set_text(l_seg, v.segText);
    else if (v.segMin > 0)  { snprintf(buf, sizeof(buf), "本段 %u 分钟", (unsigned)v.segMin); set_text(l_seg, buf); }
    else                    set_text(l_seg, "本段 -- 分钟");

    set_text(l_msg, v.msg ? v.msg : "");

    set_text(l_env, (v.env && v.env[0]) ? v.env : "");

    /* 左键文案跟状态走 */
    const char* act = "开始";
    if (v.state) {
        if (strcmp(v.state, "RUN") == 0)         act = "暂停";
        else if (strcmp(v.state, "PAUSE") == 0)  act = "继续";
        else if (strcmp(v.state, "DONE") == 0)   act = "好";
    }
    set_text(l_btn_main, act);

    if (v.pending > 0) snprintf(buf, sizeof(buf), "侧键2秒结束（%d 条待传）", v.pending);
    else               snprintf(buf, sizeof(buf), "点按钮开始，长按名字换孩子");
    set_text(l_hint, buf);
}
/* gb_ui —— 400×300 单色界面（中文）
 *
 * 重要约束：这块屏的 flush 忽略 area，走 LV_DISPLAY_RENDER_MODE_FULL，
 * 一次更新就是整屏重刷。所以任何"每秒跳一次"的显示都会闪，
 * 界面只在文本真正变化时才改标签（LVGL 不会重绘没变的标签）。 */
#pragma once
#include <lvgl.h>

enum GbLinkState { GB_LINK_OFF = 0, GB_LINK_WIFI = 1, GB_LINK_PAIRED = 2, GB_LINK_PROV = 3 };

struct GbView {
    const char* state;      // "READY" / "RUN" / "PAUSE" / "DONE" / "PROV"
    uint16_t    segMin;     // 本段分钟
    uint16_t    todayMin;   // 今日累计分钟
    const char* clock;      // "19:43"
    const char* kid;        // 当前孩子名
    int         batt;       // -1 = 读不到
    int         link;       // GbLinkState
    int         pending;    // 待同步条数
    const char* msg;        // 结算卡上的一句话，可空
    const char* segText;    // 非空则覆盖「本段 N 分钟」那行（配网提示用）
    const char* env;        // "24℃ 55%"，空则不显示（SHTC3 读不到）
};

/* 屏幕按钮的动作码：由 LVGL 线程置位，主循环消费（不在触摸回调里改状态机） */
enum GbUiAction {
    GB_ACT_NONE = 0,
    GB_ACT_TOGGLE = 1,      /* 开始 / 暂停 / 继续 */
    GB_ACT_FINISH = 2,      /* 结束本段 */
    GB_ACT_SWITCH_KID = 3,  /* 长按孩子名：切下一个孩子 */
    GB_ACT_READ_OPEN = 4,   /* 底部「读书」：进阅读页 */
    GB_ACT_READ_PREV = 5,   /* 阅读：上一页 */
    GB_ACT_READ_NEXT = 6,   /* 阅读：下一页 / 下一篇 */
    GB_ACT_READ_DONE = 7,   /* 阅读：读完打卡 */
    GB_ACT_READ_EXIT = 8,   /* 阅读：返回不打卡 */
    GB_ACT_PHOTO_OPEN = 9,  /* 底部「照片」：进照片页 */
    GB_ACT_PHOTO_PREV = 10, /* 照片：上一张 */
    GB_ACT_PHOTO_NEXT = 11, /* 照片：下一张 */
    GB_ACT_PHOTO_EXIT = 12  /* 照片：返回 */
};

/* 触摸动作回调：注册后由 gb_app 消费，UI 只负责上报"被按了哪一个" */
typedef void (*GbUiActionFn)(int code);
void gb_ui_set_action_cb(GbUiActionFn fn);

void gb_ui_begin();
void gb_ui_render(const GbView& v);

/* 阅读页：整块盖在主界面上（单色屏整屏重刷，盖一层最省事）。
   body 是已经按 23 字 × 10 行切好的一屏文本，里面用 \n 换行。 */
void gb_ui_read_show(const char* title, const char* body, int page, int total);
void gb_ui_read_hide();

/* 照片页：dsc 指向 gb_photo 里那块 1bpp 缓冲，必须比这一层活得久 */
void gb_ui_photo_show(const lv_image_dsc_t* dsc, int idx, int total, const char* name);
void gb_ui_photo_hide();
bool gb_ui_photo_visible();
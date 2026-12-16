/* gb_net —— WiFi、局域网发现、HTTP 上报
 *
 * 全部非阻塞：主循环每轮调 gb_net_poll()，内部自己限流。
 * 没配网、没配对、断网都不影响本地计时，事件进 NVS 队列等补传。 */
#pragma once
#include <Arduino.h>

void gb_net_begin();
void gb_net_poll();

int  gb_net_link();          /* GbLinkState，见 gb_ui.h */
bool gb_net_has_time();
long gb_net_time();          /* 电脑给的 epoch 秒；0 = 从没同步过 */
const char* gb_net_child();  /* 当前孩子名 */
const char* gb_net_dev();    /* 设备号（eFuse MAC 低 3 字节，形如 A669F4） */

/* ---- 孩子列表（电脑端 /children 拉下来，存 NVS） ---- */
int  gb_net_kid_count();
const char* gb_net_kid_name(int i);
const char* gb_net_kid_id(int i);
/* 选中某个孩子：存 NVS、下次 /state 与上报都带他，并立刻重拉一次状态 */
void gb_net_kid_select(const String& id, const String& name);
/* 主循环里调：还没拉到列表就慢慢重试 */
void gb_net_poll_children();

/* 结束一段时调用：先入队再尝试立刻发，发不出去下次补 */
void gb_net_publish(uint16_t minutes, const String& note);
/* 指定活动 ID 上报（阅读走 act_read，不影响计时那套默认 act） */
void gb_net_publish_act(uint16_t minutes, const String& note, const char* actId);

/* 同步 GET，给阅读页拉文章用；失败返回 false（2 秒超时，别在高频里调） */
bool gb_net_get(const String& path, String& body);
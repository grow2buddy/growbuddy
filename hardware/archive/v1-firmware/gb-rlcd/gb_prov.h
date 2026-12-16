/* gb_prov —— 首次配网 / 换网用的 SoftAP 配网页
 *
 * 触发：开机没存 SSID、或存了但 20 秒连不上、或串口敲 ap。
 * 行为：开热点 GrowBuddy-XXXXXX（密码 growbuddy2026），手机连上后
 *      浏览器打开 192.168.4.1（captive portal 会自动弹），填 SSID/密码，
 *      保存 → 写 NVS → 重启。
 *
 * 全程非阻塞：主循环每轮调 gb_prov_poll()。 */
#pragma once
#include <Arduino.h>

bool        gb_prov_active();
const char* gb_prov_ap_ssid();   /* 热点名，给屏幕显示用 */
void        gb_prov_start();     /* 扫描 + 开热点 + 起网页（约 3 秒阻塞在扫描） */
void        gb_prov_poll();      /* 处理网页请求 */
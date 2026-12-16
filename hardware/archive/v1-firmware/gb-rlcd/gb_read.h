/* gb_read —— 阅读场景
 *
 * 家长在电脑端挑好短文（≤600 字/篇），板子按页取回来显示，孩子读完按「读完」打卡。
 * 分页在电脑端做好（23 字 × 10 行 / 屏），固件只管把一屏文字贴上去，
 * 这样不用在 8MB PSRAM 上做一个中文排版引擎。
 *
 * 网络请求都是同步阻塞（跟 gb_net 的 /state 一样，2 秒超时），只在翻页和进入时发生。 */
#pragma once
#include <Arduino.h>

bool gb_read_active();
/* 进入阅读：拉列表 → 显示第一篇第 1 页。失败也会进入（显示提示），返回键可退 */
void gb_read_open();
void gb_read_prev();
void gb_read_next();
/* 读完打卡：按实际阅读时长折算分钟数，活动 act_read */
void gb_read_done();
/* 不打卡直接退 */
void gb_read_close();

/* 给主界面提示用 */
uint16_t gb_read_last_minutes();
const char* gb_read_last_title();
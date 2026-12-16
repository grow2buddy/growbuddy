/* gb_app —— 作业钟状态机
 * IDLE --短按--> RUN --短按--> PAUSE --短按--> RUN
 *                  \--长按2s--> DONE --4s--> IDLE */
#pragma once
#include <Arduino.h>

void gb_app_setup();
void gb_app_poll();
/* 电脑端给出了当天的权威累计分钟数，用来覆盖本地账本 */
void gb_app_set_today(uint16_t minutes, const String& date);
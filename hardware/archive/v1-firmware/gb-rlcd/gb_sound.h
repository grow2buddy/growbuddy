#pragma once
#include <Arduino.h>

/* 提示音。板子是 ES8311 + 功放，定时结束"叮"一声比只看屏强。
   所有函数都从主循环调（不持 GUI 锁），内部自己开关 codec。 */
void gb_sound_begin();
bool gb_sound_ready();
void gb_sound_ding();   /* 单声，短段结束/打卡 */
void gb_sound_ok();     /* 双声上行，做对了的奖励音 */
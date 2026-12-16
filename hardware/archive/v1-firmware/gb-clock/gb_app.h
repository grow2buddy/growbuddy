// gb_app.h — 作业钟应用层入口
// 用法：把本目录所有 .cpp/.h 放进官方 LVGL_Arduino 例程的同一目录，
// 在 .ino 里 setup() 末尾调 gb_setup()，loop() 里调 gb_loop()。详见 README。
#pragma once

#include <stdint.h>

enum GbMode : uint8_t { GB_IDLE = 0, GB_RUNNING, GB_PAUSED, GB_RESULT };

struct GbStatus {
  GbMode mode;
  uint32_t seg_ms;      // 本段已累计（不含暂停）
  uint32_t today_ms;    // 今天作业累计（来自 /state + 本地已上报）
  uint8_t done;         // 今日完成项数
  uint8_t total;        // 今日总项数
  bool online;
  bool synced;          // 是否已从电脑取过快照
  bool paired;          // 是否已和家庭桥配对
  uint8_t pending;      // 待补传条数
  int8_t battery_pct;   // -1 表示未知
  const char *hint;     // 一行提示（可为空）
  const char *act_name; // 当前项目名
};

void gb_setup();
void gb_loop();
GbStatus gb_status();

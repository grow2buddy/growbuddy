// gb_net.h — WiFi、发现、配对、取快照、上报、校时
#pragma once
#include <stdint.h>

void net_begin(const char *ssid, const char *pass);
void net_tick();

bool net_online();
bool net_paired();
const char *net_pair_code();      // 未配对时屏上显示的 6 位码
uint16_t net_pair_left_s();       // 配对窗口剩余秒

struct TodaySnap {
  bool ok = false;
  uint8_t done = 0;
  uint8_t total = 0;
  uint32_t minutes = 0;
  int16_t streak = 0;
  char child[24] = {0};
};
TodaySnap net_snapshot();                                   // GET /state（30 秒节流）
bool net_send_checkin(const char *actId, uint32_t minutes,
                      int64_t startEpoch, const char *note); // POST /event

int64_t gb_epoch_now();                                    // 已校时的 epoch 秒，未校时为 0
void gb_iso(int64_t epoch, char out[26]);                   // 2026-12-06T19:43:00+08:00

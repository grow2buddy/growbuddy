// gb_store.h — NVS 离线队列 + 计数
#pragma once
#include <stdint.h>

struct PendingRec {
  int64_t start;      // 段开始的 epoch 秒，0 表示当时没校时
  uint32_t minutes;
  char act[12];
};

void store_begin();
uint8_t store_count();
bool store_push(const PendingRec &r);
bool store_pop(PendingRec &r);     // 取最早一条并删掉
void store_clear();

int32_t store_counter_get(const char *key);
void store_counter_add(const char *key, int32_t delta);

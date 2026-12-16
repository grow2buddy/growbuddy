// gb_store.cpp — NVS 离线队列，最多 40 条；满了自动丢最旧的
#include "gb_store.h"
#include <Arduino.h>
#include <Preferences.h>

static Preferences prefs;
static const uint8_t MAX_RECS = 40;

#pragma pack(push, 1)
struct Packed {
  uint8_t n;
  PendingRec rec[MAX_RECS];
};
#pragma pack(pop)

static Packed buf;
static uint8_t cursor = 0;   // 下一条写入位置（环形）

static void load() {
  memset(&buf, 0, sizeof(buf));
  prefs.getBytes("b", &buf, sizeof(buf));
  if (buf.n > MAX_RECS) buf.n = 0;
  cursor = buf.n % MAX_RECS;
}

static void save() { prefs.putBytes("b", &buf, sizeof(buf)); }

void store_begin() {
  prefs.begin("gbq", false);
  load();
}

uint8_t store_count() { return buf.n; }

bool store_push(const PendingRec &r) {
  buf.rec[cursor] = r;
  cursor = (uint8_t)((cursor + 1) % MAX_RECS);
  if (buf.n < MAX_RECS) buf.n++;     // 满了就覆盖最旧的
  save();
  return true;
}

bool store_pop(PendingRec &r) {
  if (buf.n == 0) return false;
  uint8_t head = (uint8_t)((cursor + MAX_RECS - buf.n) % MAX_RECS);
  r = buf.rec[head];
  memset(&buf.rec[head], 0, sizeof(PendingRec));
  buf.n--;
  save();
  return true;
}

void store_clear() {
  memset(&buf, 0, sizeof(buf));
  cursor = 0;
  save();
}

int32_t store_counter_get(const char *key) {
  char k[16];
  snprintf(k, sizeof(k), "c_%s", key);
  return prefs.getInt(k, 0);
}

void store_counter_add(const char *key, int32_t delta) {
  char k[16];
  snprintf(k, sizeof(k), "c_%s", key);
  prefs.putInt(k, prefs.getInt(k, 0) + delta);
}

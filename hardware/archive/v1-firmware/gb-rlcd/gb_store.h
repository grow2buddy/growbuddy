/* gb_store —— 参数与离线队列的持久化层
 * 全部落在 NVS（Preferences 命名空间 gbfw），不占文件系统。 */
#pragma once
#include <Arduino.h>

struct GbDayInfo {
    String   date;      // "2026-12-10"，空串表示还没写过
    uint16_t minutes;   // 今日累计分钟
    uint16_t done;      // 今日完成段数
};

void      gb_store_begin();

/* 字符串配置：ssid / pass / token / child */
String    gb_store_str(const char* key, const char* def);
void      gb_store_set(const char* key, const String& v);

/* 今日账本：读出来顺手判跨天，跨了就当 0 处理（不立刻写） */
GbDayInfo gb_store_day();
/* 累加一段并落盘；today 与存档日期不同则先清零 */
GbDayInfo gb_store_day_add(uint16_t addMin, const String& today);
/* 用电脑端给的累计分钟数覆盖本地账本（电脑端为准） */
GbDayInfo gb_store_day_set(uint16_t minutes, const String& today);

/* 离线事件队列（最多 40 条，满了丢最旧的） */
int       gb_store_queue_len();
bool      gb_store_queue_at(int idx, String& out);
void      gb_store_queue_push(const String& json);
void      gb_store_queue_drop_front();
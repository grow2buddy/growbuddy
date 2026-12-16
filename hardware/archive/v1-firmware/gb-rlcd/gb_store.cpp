#include "gb_store.h"
#include <Preferences.h>

#define GB_QMAX 40
#define GB_NS   "gbfw"

static Preferences prefs;
static bool ready = false;

void gb_store_begin()
{
    ready = prefs.begin(GB_NS, false);
    if (!ready) Serial.println("[gb] store: NVS 打不开，参数全部走默认值");
}

String gb_store_str(const char* key, const char* def)
{
    if (!ready) return String(def);
    return prefs.getString(key, def);
}

void gb_store_set(const char* key, const String& v)
{
    if (!ready) return;
    prefs.putString(key, v);
}

GbDayInfo gb_store_day()
{
    GbDayInfo d;
    if (!ready) { d.minutes = 0; d.done = 0; return d; }
    d.date    = prefs.getString("date", "");
    d.minutes = prefs.getUShort("min", 0);
    d.done    = prefs.getUShort("done", 0);
    return d;
}

GbDayInfo gb_store_day_add(uint16_t addMin, const String& today)
{
    GbDayInfo d = gb_store_day();
    if (d.date != today) {          // 跨天：先归零
        d.date    = today;
        d.minutes = 0;
        d.done    = 0;
    }
    d.minutes += addMin;
    d.done    += 1;
    if (ready) {
        prefs.putString("date", d.date);
        prefs.putUShort("min",  d.minutes);
        prefs.putUShort("done", d.done);
    }
    return d;
}

GbDayInfo gb_store_day_set(uint16_t minutes, const String& today)
{
    GbDayInfo d;
    d.date    = today;
    d.minutes = minutes;
    d.done    = gb_store_day().done;
    if (gb_store_day().date != today) d.done = 0;
    if (ready) {
        prefs.putString("date", d.date);
        prefs.putUShort("min",  d.minutes);
        prefs.putUShort("done", d.done);
    }
    return d;
}

int gb_store_queue_len()
{
    if (!ready) return 0;
    return prefs.getUChar("qn", 0);
}

bool gb_store_queue_at(int idx, String& out)
{
    if (!ready || idx < 0 || idx >= GB_QMAX) return false;
    char k[8];
    snprintf(k, sizeof(k), "q%d", idx);
    out = prefs.getString(k, "");
    return out.length() > 0;
}

void gb_store_queue_push(const String& json)
{
    if (!ready) return;
    int n = prefs.getUChar("qn", 0);
    char k[8];
    if (n >= GB_QMAX) {             // 满了：整体前移，丢最旧
        for (int i = 1; i < GB_QMAX; ++i) {
            snprintf(k, sizeof(k), "q%d", i);
            String v = prefs.getString(k, "");
            snprintf(k, sizeof(k), "q%d", i - 1);
            prefs.putString(k, v);
        }
        n = GB_QMAX - 1;
        prefs.putUChar("qn", n);
    }
    snprintf(k, sizeof(k), "q%d", n);
    prefs.putString(k, json);
    prefs.putUChar("qn", n + 1);
}

void gb_store_queue_drop_front()
{
    if (!ready) return;
    int n = prefs.getUChar("qn", 0);
    if (n <= 0) return;
    char k[8];
    for (int i = 1; i < n; ++i) {
        snprintf(k, sizeof(k), "q%d", i);
        String v = prefs.getString(k, "");
        snprintf(k, sizeof(k), "q%d", i - 1);
        prefs.putString(k, v);
    }
    snprintf(k, sizeof(k), "q%d", n - 1);
    prefs.remove(k);
    prefs.putUChar("qn", n - 1);
}
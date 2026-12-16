#include "gb_sensor.h"
#include "bsp/esp-bsp.h"

static float s_temp = 0, s_humi = 0;
static bool  s_ok = false;
static char  s_text[24] = "";
static uint32_t s_last = 0;

void gb_sensor_begin() {
    esp_err_t r = shtc3_init();
    Serial.printf("[gb] SHTC3 init %s\n", r == ESP_OK ? "ok" : esp_err_to_name(r));
}

void gb_sensor_poll() {
    uint32_t now = millis();
    if (s_last && now - s_last < 30000) return;
    s_last = now ? now : 1;
    float t = 0, h = 0;
    if (bsp_sensor_read_environment(&t, &h) == ESP_OK) {
        s_ok = true;
        /* 屏上只留整数，抖动没意义 */
        if (fabsf(t - s_temp) >= 0.5f || fabsf(h - s_humi) >= 1.0f || s_text[0] == 0) {
            s_temp = t; s_humi = h;
            /* 字库只有 GB2312 一级字，℃ 不在里面会显示成空心方块，所以写「度」 */
            snprintf(s_text, sizeof s_text, "%.0f度 %.0f%%", t, h);
            Serial.printf("[gb] 温湿度 %.1fC %.1f%%\n", t, h);
        }
    }
}

bool  gb_sensor_valid() { return s_ok; }
float gb_sensor_temp()  { return s_temp; }
float gb_sensor_humi()  { return s_humi; }
const char* gb_sensor_text() { return s_text; }
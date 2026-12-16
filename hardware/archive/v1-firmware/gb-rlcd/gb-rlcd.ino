/* GrowBuddy 作业钟 —— ESP32-S3-Touch-RLCD-4.2B
 *
 * 「今天做没做、做了多久」这一件事的设备端。
 * 屏幕、触摸、RTC、电量、按键全部走微雪 board_config，不重复造轮子。
 *
 * 按键：KEY(GPIO18) 短按 = 开始 / 暂停 / 继续；长按 2 秒 = 结束并记账
 * 显示：整屏重刷的屏，只按分钟更新，不显示秒
 */
#include <Arduino.h>
#include <board_config.h>

#include "gb_app.h"

static void gb_task(void* ctx)
{
    (void)ctx;
    gb_app_setup();
    for (;;) {
        gb_app_poll();
        vTaskDelay(pdMS_TO_TICKS(20));   /* 50 → 20ms：按键/串口拾取更快 */
    }
}

void setup()
{
    Serial.begin(115200);
    delay(400);
    Serial.println("\n[gb] GrowBuddy 作业钟 (RLCD 4.2B)");

    /* 显示和外设操作放在独立任务里，给足栈（WiFi + LVGL + 文件系统都不轻） */
    BaseType_t ok = xTaskCreate(gb_task, "gb", 16384, nullptr, 2, nullptr);
    if (ok != pdPASS) Serial.println("[gb] 任务创建失败");
}

void loop()
{
    delay(1000);
}
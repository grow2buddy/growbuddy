#pragma once
#include <Arduino.h>

/* SHTC3：板载温湿度。读一次几毫秒，30 秒刷一次就够。 */
void  gb_sensor_begin();
void  gb_sensor_poll();
bool  gb_sensor_valid();
float gb_sensor_temp();
float gb_sensor_humi();
const char* gb_sensor_text();   /* "24℃ 55%"，无效时返回 "" */
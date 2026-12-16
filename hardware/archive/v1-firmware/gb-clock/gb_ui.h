// gb_ui.h — 四个状态，一屏一句话
#pragma once
#include "gb_app.h"

void ui_init();
void ui_render(const GbStatus &s);
void ui_show_pair_code(const char *code, const char *ssid);
void ui_toast(const char *msg, uint32_t ms = 1500);

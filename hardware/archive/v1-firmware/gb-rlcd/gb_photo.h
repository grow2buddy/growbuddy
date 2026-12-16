#pragma once
#include <lvgl.h>

/* SD 卡里的照片：JPEG → 8bit 灰度 → 有序抖动 → 1bpp，整块交给 LVGL 显示。
   流程照抄官方 photo_service.c（先探尺寸、再解码），组件换成 TJpgDec。 */

#define GB_PHOTO_W 384
#define GB_PHOTO_H 232

bool  gb_photo_begin();          /* 挂载 SD + 扫目录，返回是否有照片 */
int   gb_photo_count();
const char* gb_photo_name(int i);
const char* gb_photo_err();      /* 失败原因，给界面/串口用 */
void  gb_photo_report();         /* 串口打印挂载与照片清单 */
bool  gb_photo_show(int i);      /* 解码第 i 张，成功后取 dsc 上屏 */
bool  gb_photo_show_test();      /* 用内置测试图走同一条链路（无卡时报错分支靠它验） */
const lv_image_dsc_t* gb_photo_dsc();void  gb_photo_dump_ascii();      /* 串口打印字符图，核对抖动结果 */

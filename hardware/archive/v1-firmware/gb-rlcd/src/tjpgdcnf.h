/* TJpgDec 配置（GrowBuddy 用）
 *
 * JD_FORMAT = 0（RGB888）：这个副本的灰度输出（2）在 jd_mcu_output 里没有
 * 真正把 Y 写进 workbuf，实测出来是一片残值，所以老老实实解 RGB，
 * 在我们的输出回调里 (77R+150G+29B)>>8 转灰度，一步一步能验。
 */
#pragma once

#define JD_SZBUF        512   /* 输入流缓冲：SD 卡一次读 512B 刚好一扇区 */
#define JD_FORMAT       0     /* 0:RGB888  1:RGB565  2:Grayscale(本副本不可用) */
#define JD_USE_SCALE    1     /* 开降采样：1/1、1/2、1/4、1/8 */
#define JD_TBLCLIP      1
#define JD_FASTDECODE   0
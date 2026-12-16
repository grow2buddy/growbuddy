#include "gb_photo.h"
#include <Arduino.h>
#include <stdio.h>
#include <string.h>
#include <strings.h>
#include <dirent.h>
#include <sys/stat.h>
#include <math.h>
#include "bsp/esp-bsp.h"
#include "src/tjpgd.h"
#include "src/gb_test_jpg.h"

#define PH_STRIDE   (GB_PHOTO_W / 8)          /* 48 */
#define PH_BITMAP   (PH_STRIDE * GB_PHOTO_H)  /* 11136 */
#define PH_MAX      24
#define PH_DEC_CAP (1600 * 1024)              /* 灰度中间缓冲上限 1.6MB，超了降一档（别让 1200 万像素的图解码卡两秒） */

static uint8_t* s_buf = nullptr;              /* 8B 调色板 + 位图，PSRAM */
static lv_image_dsc_t s_dsc;
static char s_path[PH_MAX][112];
static char s_name[PH_MAX][32];
static int  s_n = 0;
static bool s_mounted = false;
static char s_err[80] = "";
static uint8_t s_pool[4096] __attribute__((aligned(4)));
static uint8_t* s_gray = nullptr;
static size_t   s_gray_cap = 0;

const char* gb_photo_err() { return s_err; }
int  gb_photo_count() { return s_n; }
const char* gb_photo_name(int i) { return (i >= 0 && i < s_n) ? s_name[i] : ""; }
const lv_image_dsc_t* gb_photo_dsc() { return &s_dsc; }

static bool isJpeg(const char* n) {
    size_t l = strlen(n);
    if (l < 5) return false;
    const char* e = n + l - 4;
    return !strcasecmp(e, ".jpg") || !strcasecmp(n + l - 5, ".jpeg");
}

static void scanDir(const char* dir) {
    DIR* d = opendir(dir);
    if (!d) return;
    struct dirent* e;
    while ((e = readdir(d)) != nullptr && s_n < PH_MAX) {
        if (e->d_name[0] == '.' || !isJpeg(e->d_name)) continue;
        snprintf(s_path[s_n], sizeof s_path[0], "%s/%s", dir, e->d_name);
        snprintf(s_name[s_n], sizeof s_name[0], "%s", e->d_name);
        s_n++;
    }
    closedir(d);
}

/* 名字排序，保证"上一张/下一张"顺序稳定 */
static void sortPhotos() {
    for (int i = 1; i < s_n; i++) {
        char p[112], nm[32];
        memcpy(p, s_path[i], sizeof p); memcpy(nm, s_name[i], sizeof nm);
        int j = i - 1;
        while (j >= 0 && strcasecmp(s_name[j], nm) > 0) {
            memcpy(s_path[j + 1], s_path[j], sizeof p); memcpy(s_name[j + 1], s_name[j], sizeof nm);
            j--;
        }
        memcpy(s_path[j + 1], p, sizeof p); memcpy(s_name[j + 1], nm, sizeof nm);
    }
}

bool gb_photo_begin() {
    if (s_n > 0) return true;
    s_err[0] = 0;
    if (!s_mounted) {
        esp_err_t r = bsp_sdcard_mount();
        if (r != ESP_OK) {
            snprintf(s_err, sizeof s_err, "没插卡或读不到卡");
            Serial.printf("[gb] SD 挂载失败 %s\n", esp_err_to_name(r));
            return false;
        }
        s_mounted = true;
    }
    bsp_sdcard_info_t si;
    if (bsp_sdcard_get_info(&si) == ESP_OK)
        Serial.printf("[gb] SD %.0fMB 可用 %.0fMB\n", si.total_bytes / 1048576.0, si.free_bytes / 1048576.0);

    scanDir(BSP_SD_MOUNT_POINT);
    scanDir(BSP_SD_MOUNT_POINT "/photos");
    scanDir(BSP_SD_MOUNT_POINT "/pictures");
    scanDir(BSP_SD_MOUNT_POINT "/DCIM");
    sortPhotos();
    if (s_n == 0) { snprintf(s_err, sizeof s_err, "卡里没有 jpg"); return false; }
    return true;
}

void gb_photo_report() {
    Serial.printf("[gb] SD %s，照片 %d 张\n", s_mounted ? "已挂载" : "未挂载", s_n);
    if (s_err[0]) Serial.printf("[gb] %s\n", s_err);
    for (int i = 0; i < s_n; i++) Serial.printf("  %d) %s\n", i + 1, s_name[i]);
}

/* ---- TJpgDec 回调 ---- */
struct Ctx {
    FILE* f;                 /* 卡里的文件 */
    const uint8_t* mem;      /* 或者内存里的一段 JPEG（内置测试图） */
    size_t memLen, memPos;
    uint8_t* gray;
    int gw;
};

static unsigned int inCb(JDEC* jd, uint8_t* buf, unsigned int n) {
    Ctx* c = (Ctx*)jd->device;
    if (!c) return 0;

    /* TJpgDec 跳过不关心的段时会传 buf=NULL，只要求"跳过 n 字节"，
       这里必须自己吃掉，否则就是往空指针 memcpy（实测 panik） */
    if (!buf) {
        if (c->mem) {
            size_t left = c->memLen - c->memPos;
            size_t k = n < left ? n : left;
            c->memPos += k;
            return (unsigned int)k;
        }
        if (c->f && fseek(c->f, (long)n, SEEK_CUR) == 0) return n;
        return 0;
    }

    if (c->mem) {
        size_t left = c->memLen - c->memPos;
        if (n > left) n = (unsigned int)left;
        memcpy(buf, c->mem + c->memPos, n);
        c->memPos += n;
        return n;
    }
    if (!c->f) return 0;
    return (unsigned int)fread(buf, 1, n, c->f);
}

static int outCb(JDEC* jd, void* bitmap, JRECT* rect) {
    Ctx* c = (Ctx*)jd->device;
    if (!c || !c->gray) return 0;
    const uint8_t* s = (const uint8_t*)bitmap;   /* TJpgDec 给的是 B,G,R 顺序 */
    int w = rect->right - rect->left + 1;
    for (int y = rect->top; y <= rect->bottom; y++) {
        uint8_t* d = c->gray + (size_t)y * c->gw + rect->left;
        for (int x = 0; x < w; x++) {
            uint8_t b = *s++, g = *s++, r = *s++;
            *d++ = (uint8_t)(((uint16_t)r * 77 + (uint16_t)g * 150 + (uint16_t)b * 29) >> 8);
        }
    }
    return 1;
}

/* 8×8 有序抖动矩阵：把灰度压成 1bit 时保留明暗层次，
   直接阈值切会丢掉脸部的过渡，抖一下才看得出人。 */
static const uint8_t BAYER[8][8] = {
    { 0, 32,  8, 40,  2, 34, 10, 42},
    {48, 16, 56, 24, 50, 18, 58, 26},
    {12, 44,  4, 36, 14, 46,  6, 38},
    {60, 28, 52, 20, 62, 30, 54, 22},
    { 3, 35, 11, 43,  1, 33,  9, 41},
    {51, 19, 59, 27, 49, 17, 57, 25},
    {15, 47,  7, 39, 13, 45,  5, 37},
    {63, 31, 55, 23, 61, 29, 53, 21}
};

static bool ensureBuf() {
    if (s_buf) return true;
    s_buf = (uint8_t*)heap_caps_malloc(8 + PH_BITMAP, MALLOC_CAP_SPIRAM);
    if (!s_buf) { snprintf(s_err, sizeof s_err, "内存不够"); return false; }
    /* LVGL 的 I1 图要求数据前带 8 字节调色板：0=黑 1=白 */
    static const uint8_t pal[8] = {0x00, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
    memcpy(s_buf, pal, 8);
    s_dsc.header.magic  = LV_IMAGE_HEADER_MAGIC;
    s_dsc.header.cf     = LV_COLOR_FORMAT_I1;
    s_dsc.header.w      = GB_PHOTO_W;
    s_dsc.header.h      = GB_PHOTO_H;
    s_dsc.header.stride = PH_STRIDE;
    s_dsc.data_size     = 8 + PH_BITMAP;
    s_dsc.data          = s_buf;
    return true;
}

/* 解码 → 灰度 → 抖动 → 1bpp：文件与内存两条入口共用这一段 */
static bool decodeAndShow(Ctx& ctx, const char* tag)
{
    JDEC jd;
    uint32_t t0 = millis();
    JRESULT rc = jd_prepare(&jd, inCb, s_pool, sizeof s_pool, &ctx);
    if (rc != JDR_OK) {
        snprintf(s_err, sizeof s_err, "解码失败(%d)", (int)rc);
        Serial.printf("[gb] 照片 %s jd_prepare=%d\n", tag, (int)rc);
        return false;
    }
    int fw = jd.width, fh = jd.height;

    /* 先探尺寸再定缩放：够铺满 384×232 就用最清楚的档，内存超标就退一档；
       比屏还小的图不降采样，直接原尺寸放大，别浪费像素 */
    int scale = 0, sw = fw, sh = fh;
    for (int s = 0; s <= 3; s++) {
        int w = fw >> s, h = fh >> s;
        if (w < GB_PHOTO_W || h < GB_PHOTO_H) continue;
        if ((size_t)w * h > PH_DEC_CAP) continue;
        scale = s; sw = w; sh = h;
        break;
    }
    if (sw < 1 || sh < 1) { snprintf(s_err, sizeof s_err, "图片尺寸异常"); return false; }

    size_t need = (size_t)sw * sh;
    if (need > s_gray_cap) {
        uint8_t* p = (uint8_t*)heap_caps_malloc(need, MALLOC_CAP_SPIRAM);
        if (!p) { snprintf(s_err, sizeof s_err, "灰度缓冲失败"); return false; }
        if (s_gray) free(s_gray);
        s_gray = p; s_gray_cap = need;
    }
    ctx.gray = s_gray;
    ctx.gw   = sw;

    rc = jd_decomp(&jd, outCb, (uint8_t)scale);
    if (rc != JDR_OK) { snprintf(s_err, sizeof s_err, "解码中断(%d)", (int)rc); return false; }

    /* 等比缩进 384×232 画布，四周留白（白 = 亮，单色屏上就是干净底） */
    float k = fminf((float)GB_PHOTO_W / sw, (float)GB_PHOTO_H / sh);
    int dw = (int)(sw * k + 0.5f), dh = (int)(sh * k + 0.5f);
    if (dw > GB_PHOTO_W) dw = GB_PHOTO_W;
    if (dh > GB_PHOTO_H) dh = GB_PHOTO_H;
    int ox = (GB_PHOTO_W - dw) / 2, oy = (GB_PHOTO_H - dh) / 2;

    uint8_t* bmp = s_buf + 8;

    /* 逐行组装：画布内按 Bayer 阈值定黑白，画布外（留白）整行白。
       之前是"先铺白再置位"，只会越置越白，永远出不了黑。 */
    uint8_t rowbuf[PH_STRIDE];
    for (int y = 0; y < GB_PHOTO_H; y++) {
        memset(rowbuf, 0xFF, sizeof rowbuf);
        if (y >= oy && y < oy + dh) {
            int sy = (int)((long)(y - oy) * sh / dh);
            const uint8_t* src = s_gray + (size_t)sy * sw;
            const uint8_t* bayer = BAYER[y & 7];
            for (int x = 0; x < dw; x++) {
                int sx = (int)((long)x * sw / dw);
                int px = ox + x;
                float th = (bayer[px & 7] + 0.5f) * 4.0f;   /* 0..255 */
                if ((float)src[sx] >= th) rowbuf[px >> 3] |=  (uint8_t)(0x80 >> (px & 7));
                else                      rowbuf[px >> 3] &= (uint8_t)~(0x80 >> (px & 7));
            }
        }
        memcpy(bmp + (size_t)y * PH_STRIDE, rowbuf, PH_STRIDE);
    }

    /* 灰度统计：远端点不到屏，靠它确认解码不是一片死白/死黑 */
    {
        uint32_t sum = 0; uint8_t lo = 255, hi = 0;
        for (size_t k = 0; k < need; k++) {
            uint8_t g = s_gray[k];
            sum += g; if (g < lo) lo = g; if (g > hi) hi = g;
        }
        Serial.printf("[gb] 灰度 min=%u avg=%lu max=%u\n",
                      (unsigned)lo, (unsigned long)(sum / need), (unsigned)hi);
    }

    Serial.printf("[gb] 照片 %s %dx%d -> 1/%d %dx%d 抖动 %lums\n",
                  tag, fw, fh, 1 << scale, sw, sh, (unsigned long)(millis() - t0));
    s_err[0] = 0;
    return true;
}

bool gb_photo_show(int i)
{
    if (i < 0 || i >= s_n) { snprintf(s_err, sizeof s_err, "没有第 %d 张", i + 1); return false; }
    if (!ensureBuf()) return false;

    FILE* f = fopen(s_path[i], "rb");
    if (!f) { snprintf(s_err, sizeof s_err, "打不开 %s", s_name[i]); return false; }

    Ctx ctx;
    memset(&ctx, 0, sizeof ctx);
    ctx.f = f;
    bool ok = decodeAndShow(ctx, s_name[i]);
    fclose(f);
    return ok;
}

/* 无卡也能验证整条链路：解码内存里那张内置测试图 */
bool gb_photo_show_test()
{
    if (!ensureBuf()) return false;
    Ctx ctx;
    memset(&ctx, 0, sizeof ctx);
    ctx.mem    = GB_TEST_JPG;
    ctx.memLen = GB_TEST_JPG_LEN;
    return decodeAndShow(ctx, "内置测试图");
}

/* 串口把当前 1bpp 缓冲按 8×8 采样打成字符图：
   远端看不到屏，就用它核对抖动结果是不是"该黑的地方黑"。 */
void gb_photo_dump_ascii()
{
    if (!s_buf) { Serial.println("[gb] 还没有照片缓冲"); return; }
    const uint8_t* bmp = s_buf + 8;
    int total = GB_PHOTO_W * GB_PHOTO_H, white = 0;
    for (int i = 0; i < PH_BITMAP; i++) white += __builtin_popcount(bmp[i]);
    Serial.printf("[gb] 位图 %dx%d 黑色占比 %.1f%%\n",
                  GB_PHOTO_W, GB_PHOTO_H, 100.0f * (total - white) / total);

    for (int by = 0; by < GB_PHOTO_H; by += 8) {
        char row[GB_PHOTO_W / 8 + 1];
        int n = 0;
        for (int bx = 0; bx < GB_PHOTO_W; bx += 8) {
            int black = 0;
            for (int y = by; y < by + 8 && y < GB_PHOTO_H; y++) {
                const uint8_t* p = bmp + (size_t)y * PH_STRIDE;
                for (int x = bx; x < bx + 8; x++) {
                    if (!(p[x >> 3] & (0x80 >> (x & 7)))) black++;
                }
            }
            row[n++] = black >= 48 ? '#' : black >= 24 ? '+' : black >= 8 ? '.' : ' ';
        }
        row[n] = 0;
        Serial.printf("  |%s|\n", row);
    }
}

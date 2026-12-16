#include "gb_sound.h"
#include "bsp/esp-bsp.h"
#include <math.h>

#define RATE BSP_AUDIO_PLAYBACK_RATE

static bool s_ready = false;
static int16_t* s_buf = nullptr;
static size_t   s_cap = 0;      /* 采样点数 */

/* 正弦 + 两端 8ms 淡入淡出，避免"啪"的爆音 */
static size_t tone(int16_t* p, size_t at, float hz, int ms, float amp) {
    size_t n = (size_t)(RATE * ms / 1000);
    size_t ramp = (size_t)(RATE * 8 / 1000);
    for (size_t i = 0; i < n; i++) {
        float g = 1.0f;
        if (i < ramp)        g = (float)i / ramp;
        else if (i > n - ramp) g = (float)(n - i) / ramp;
        p[at + i] = (int16_t)(sinf(2.0f * (float)M_PI * hz * i / RATE) * amp * g * 32767.0f);
    }
    return at + n;
}

void gb_sound_begin() {
    esp_err_t r = bsp_audio_init(NULL);
    if (r != ESP_OK) { Serial.printf("[gb] 音频 init 失败 %s\n", esp_err_to_name(r)); return; }
    if (!bsp_audio_codec_speaker_init()) { Serial.println("[gb] 音频 codec 失败"); return; }
    bsp_audio_volume_init();
    bsp_audio_volume_set(60);
    bsp_audio_poweramp_enable(true);
    s_cap = (size_t)(RATE * 1.0f);         /* 最长 1 秒 */
    s_buf = (int16_t*)heap_caps_malloc(s_cap * sizeof(int16_t), MALLOC_CAP_SPIRAM);
    if (!s_buf) { Serial.println("[gb] 音频缓冲失败"); return; }
    s_ready = true;
    Serial.println("[gb] 音频就绪 24000Hz mono");
}

bool gb_sound_ready() { return s_ready; }

static void play(size_t n) {
    if (!s_ready) return;
    if (bsp_audio_playback_open() != ESP_OK) return;
    bsp_audio_playback_write(s_buf, n * sizeof(int16_t));
    bsp_audio_playback_drain();
    bsp_audio_playback_close();
}

void gb_sound_ding() {
    if (!s_ready) return;
    size_t n = tone(s_buf, 0, 1047.0f, 130, 0.35f);
    play(n);
}

void gb_sound_ok() {
    if (!s_ready) return;
    size_t n = tone(s_buf, 0, 880.0f, 110, 0.32f);
    n = tone(s_buf, n, 1319.0f, 170, 0.32f);
    play(n);
}
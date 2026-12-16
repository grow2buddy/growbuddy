#include "gb_app.h"
#include <Arduino.h>
#include <board_config.h>
#include <time.h>
#include <math.h>

#include "gb_ui.h"
#include "gb_store.h"
#include "gb_net.h"
#include "gb_prov.h"
#include "gb_read.h"
#include "gb_photo.h"
#include "gb_sensor.h"
#include "gb_sound.h"
#include <WiFi.h>

#define GB_MIN_SEG_SEC    60      /* 少于 1 分钟不记 */
#define GB_LONG_PRESS_MS  2000
#define GB_RESULT_HOLD_MS 4000

enum GbState { ST_IDLE, ST_RUN, ST_PAUSE, ST_RESULT };

static GbState  st = ST_IDLE;
static uint32_t segAccumMs = 0;
static uint32_t lastTickMs  = 0;
static uint32_t resultAtMs  = 0;

static uint16_t todayMin  = 0;
static uint16_t segMin    = 0;
static String   todayDate;
static char     msgBuf[48] = "";
static time_t   segStartEpoch = 0;

/* 时间基准：RTC 或电脑给的 serverTime，加 millis 外推 */
static time_t   tBase = 0;
static uint32_t tBaseMs = 0;
static bool     tValid  = false;

static int      battPct = -1;
static uint32_t lastBattMs = 0;
static uint32_t lastRenderMs = 0;

/* 常态最多每 400ms 刷一次（整屏 1bpp 重刷 + RLCD 面板本身有响应延迟，刷太勤没意义）；
   按键动作要立刻见效，见 render() 注释 */
#define GB_RENDER_EVERY_MS 400u

/* 按键 */
static uint32_t lastPressCount = 0;
static bool     holdActive = false;
static bool     longFired  = false;
static uint32_t holdStartMs = 0;
static bool     suppressPress = false;
static uint32_t suppressAtMs = 0;

/* 触摸回调跑在 LVGL 线程里，不能在那里改状态机：只置位，主循环消费 */
static volatile int uiAction = GB_ACT_NONE;

/* ---------------- 时间 ---------------- */
static time_t gb_now()
{
    if (!tValid) return 0;
    return tBase + (time_t)((millis() - tBaseMs) / 1000);
}

static void gb_set_time(time_t t)
{
    tBase = t; tBaseMs = millis(); tValid = true;
}

/* 自己算 epoch，不依赖 timegm —— xtensa 新工具链里没声明它 */
static int64_t days_from_civil(int y, unsigned m, unsigned d)
{
    y -= (m <= 2);
    const int era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = (unsigned)(y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return (int64_t)era * 146097 + (int64_t)doe - 719468;
}

/* 入参是「北京时间」的年月日时分秒，返回真正的 epoch（UTC 秒）。
   显示端统一 +8 小时，所以这里必须减掉，否则整体偏 8 小时。 */
static time_t gb_make_epoch(int y, int mo, int d, int h, int mi, int s)
{
    int64_t days = days_from_civil(y, (unsigned)mo, (unsigned)d);
    return (time_t)(days * 86400 + h * 3600 + mi * 60 + s - 8 * 3600);
}

static void gb_fmt_date(time_t t, char* out, size_t n)
{
    if (t <= 0) { snprintf(out, n, "unknown"); return; }
    struct tm tmv; time_t lt = t + 8 * 3600; gmtime_r(&lt, &tmv);
    snprintf(out, n, "%04d-%02d-%02d", tmv.tm_year + 1900, tmv.tm_mon + 1, tmv.tm_mday);
}

static void gb_fmt_clock(time_t t, char* out, size_t n)
{
    if (t <= 0) { snprintf(out, n, "--:--"); return; }
    struct tm tmv; time_t lt = t + 8 * 3600; gmtime_r(&lt, &tmv);
    snprintf(out, n, "%02d:%02d", tmv.tm_hour, tmv.tm_min);
}

static void gb_rtc_write(time_t t)
{
    if (t <= 0) return;
    struct tm tmv; time_t lt = t + 8 * 3600; gmtime_r(&lt, &tmv);
    bsp_sensor_datetime_t dt;
    dt.year = tmv.tm_year + 1900; dt.month = tmv.tm_mon + 1; dt.day = tmv.tm_mday;
    dt.weekday = tmv.tm_wday;
    dt.hour = tmv.tm_hour; dt.minute = tmv.tm_min; dt.second = tmv.tm_sec;
    bsp_sensor_set_datetime(&dt);
}

void gb_app_set_today(uint16_t minutes, const String& date)
{
    if (todayDate == date && todayMin == minutes) return;
    todayDate = date;
    GbDayInfo info = gb_store_day_set(minutes, date);
    todayMin = info.minutes;
    Serial.printf("[gb] 今日对齐电脑端: %s %u min\n", date.c_str(), (unsigned)minutes);
}

/* ---------------- 时长的可读形式 ---------------- */
static uint16_t seg_seconds() { return (uint16_t)(segAccumMs / 1000); }
static uint16_t seg_minutes() { return (uint16_t)(segAccumMs / 60000); }

/* ---------------- 状态机 ---------------- */
static void start_run()
{
    segAccumMs    = 0;
    lastTickMs    = millis();
    segStartEpoch = gb_now();
    segMin        = 0;
    msgBuf[0]     = 0;
    st = ST_RUN;
    Serial.println("[gb] RUN");
}

static void finish_segment(uint32_t now)
{
    uint32_t sec = segAccumMs / 1000;
    Serial.printf("[gb] finish %u s\n", (unsigned)sec);

    if (sec < GB_MIN_SEG_SEC) {
        st = ST_RESULT; resultAtMs = now + 3000;
        snprintf(msgBuf, sizeof(msgBuf), "太短了，没到 1 分钟，没记");
        segAccumMs = 0;
        segMin = 0;
        return;
    }
    gb_sound_ok();          /* 正儿八经记上账才响，太短的段不奖励 */

    uint16_t m = (uint16_t)(sec / 60);
    segMin = m;

    /* 跨天判断用当前日期 */
    char d[16]; gb_fmt_date(gb_now(), d, sizeof(d));
    todayDate = d;
    GbDayInfo info = gb_store_day_add(m, todayDate);
    todayMin = info.minutes;

    /* 事件 note：段起止时间，便于家长核对 */
    char t1[8] = "--:--", t2[8] = "--:--";
    gb_fmt_clock(segStartEpoch, t1, sizeof(t1));
    gb_fmt_clock(gb_now(), t2, sizeof(t2));
    String note = String("seg ") + t1 + "-" + t2;

    if (gb_net_has_time()) {
        gb_net_publish(m, note);
        snprintf(msgBuf, sizeof(msgBuf), "已记 %u 分钟，今日 %u", (unsigned)m, (unsigned)todayMin);
    } else {
        snprintf(msgBuf, sizeof(msgBuf), "已记 %u 分钟（还没对上时间）", (unsigned)m);
    }

    segAccumMs = 0;
    st = ST_RESULT;
    resultAtMs = now + GB_RESULT_HOLD_MS;
}

/* ---------------- 照片页 ---------------- */
static int  photoIdx = 0;
static bool photoOpen = false;
static uint32_t msgClearMs = 0;

/* 一句话提示，4 秒后自己消失（不动计时状态机） */
static void flash_msg(const char* s)
{
    snprintf(msgBuf, sizeof(msgBuf), "%s", s ? s : "");
    msgClearMs = millis() + 4000;
    lastRenderMs = 0;
}

static void photo_show_current()
{
    if (gb_photo_show(photoIdx)) {
        gb_ui_photo_show(gb_photo_dsc(), photoIdx + 1, gb_photo_count(), gb_photo_name(photoIdx));
        Serial.printf("[gb] 照片 %d/%d %s\n", photoIdx + 1, gb_photo_count(), gb_photo_name(photoIdx));
    } else {
        Serial.printf("[gb] 照片失败 %s\n", gb_photo_err());
        flash_msg(gb_photo_err());
    }
}

static void photo_open()
{
    if (photoOpen) return;
    uint32_t t0 = millis();
    if (!gb_photo_begin()) {
        Serial.printf("[gb] 照片页打不开：%s\n", gb_photo_err());
        flash_msg(gb_photo_err());
        return;
    }
    photoIdx = 0;
    photoOpen = true;
    photo_show_current();
    Serial.printf("[gb] 打开照片页 %lums\n", (unsigned long)(millis() - t0));
}

static void photo_step(int d)
{
    if (!photoOpen) return;
    int n = gb_photo_count();
    if (n <= 0) return;
    photoIdx = (photoIdx + d + n) % n;
    photo_show_current();
}

static void photo_close()
{
    if (!photoOpen) return;
    photoOpen = false;
    gb_ui_photo_hide();
    Serial.println("[gb] 退出照片页");
}

static void on_short_press()
{
    uint32_t now = millis();
    /* 阅读页里侧键当退出用：别让「按一下」把作业计时开了 */
    if (gb_read_active()) {
        gb_read_close();
        return;
    }
    if (photoOpen) {
        photo_close();
        return;
    }
    switch (st) {
        case ST_IDLE:
            start_run();
            break;
        case ST_RUN:
            st = ST_PAUSE;
            Serial.println("[gb] PAUSE");
            break;
        case ST_PAUSE:
            lastTickMs = now;
            st = ST_RUN;
            Serial.println("[gb] RESUME");
            break;
        case ST_RESULT:
            st = ST_IDLE;
            msgBuf[0] = 0;
            segMin = 0;
            break;
    }
}

static void poll_buttons(uint32_t now)
{
    bool pressed = false;
    bsp_button_get_pressed(BSP_BUTTON_ID_USER, &pressed);

    if (pressed) {
        if (!holdActive) { holdActive = true; holdStartMs = now; longFired = false; }
        else if (!longFired && now - holdStartMs >= GB_LONG_PRESS_MS) {
            longFired = true;
            if (gb_read_active()) {
                gb_read_close();
                suppressPress = true;
                suppressAtMs  = now;
            } else if (st == ST_RUN || st == ST_PAUSE) {
                finish_segment(now);
                suppressPress = true;      /* 松手时的计数不要当成短按 */
                suppressAtMs  = now;
            }
        }
    } else {
        holdActive = false;
        longFired  = false;
    }

    uint32_t c = bsp_user_button_get_press_count();
    if (c != lastPressCount) {
        lastPressCount = c;
        if (suppressPress) { suppressPress = false; return; }
        on_short_press();
    }
    if (suppressPress && now - suppressAtMs > 3000) suppressPress = false;
}

/* ---------------- 渲染 ---------------- */
static void render(uint32_t now)
{
    /* 按键后的那次重绘要立刻画：lastRenderMs 置 0 等于跳过下面的 500ms 限流，
       否则「点了一下」最多要等半秒屏上才变，手感就是卡。 */
    if (now - lastRenderMs < GB_RENDER_EVERY_MS) return;
    lastRenderMs = now;

    /* 阅读页 / 照片页盖在上面：主界面别跟着重画，省得整屏闪 */
    if (gb_read_active()) return;
    if (gb_ui_photo_visible()) return;

    static char clock[8] = "--:--";
    gb_fmt_clock(gb_now(), clock, sizeof(clock));

    const char* state = "READY";
    if (st == ST_RUN)         state = "RUN";
    else if (st == ST_PAUSE)  state = "PAUSE";
    else if (st == ST_RESULT) state = "DONE";

    GbView v;
    v.state    = state;
    v.segMin   = (st == ST_RUN || st == ST_PAUSE) ? seg_minutes() : segMin;
    v.todayMin = todayMin;
    v.clock    = clock;
    v.kid      = gb_net_child();
    v.batt     = battPct;
    v.link     = gb_net_link();
    v.pending  = gb_store_queue_len();
    v.msg      = msgBuf;
    v.segText  = nullptr;
    v.env      = gb_sensor_text();

    /* 配网模式：把热点名和地址直接印在屏上，省得家长翻文档 */
    static char provSeg[40];
    if (gb_prov_active()) {
        snprintf(provSeg, sizeof(provSeg), "连热点 %s", gb_prov_ap_ssid());
        v.state   = "PROV";
        v.link    = GB_LINK_PROV;
        v.segText = provSeg;
        v.msg     = "浏览器打开 192.168.4.1";
    }

    uint32_t t0 = millis();
    if (!bsp_display_lock(100)) return;
    gb_ui_render(v);
    lv_refr_now(NULL);          /* 这一帧立刻推出去，不等 LVGL 任务的下一次 tick */
    bsp_display_unlock();

    uint32_t dt = millis() - t0;
    static uint8_t dbgFrames = 0;
    if (dbgFrames < 12) { dbgFrames++; Serial.printf("[gb] 刷一帧 %u ms\n", (unsigned)dt); }
}

/* 编译时间当初始时间：板子第一次开机、RTC 还没被人对过时用它兜底，
   之后就由电脑端 serverTime 校正。总比停在 4 月强。 */
static time_t gb_build_time()
{
    static const char* mon[] = {"Jan","Feb","Mar","Apr","May","Jun",
                                "Jul","Aug","Sep","Oct","Nov","Dec"};
    char mbuf[4] = {0};
    int d = 1, y = 2026, mo = 1, h = 0, mi = 0, s = 0;
    sscanf(__DATE__, "%3s %d %d", mbuf, &d, &y);
    for (int i = 0; i < 12; i++) if (!strncmp(mbuf, mon[i], 3)) { mo = i + 1; break; }
    sscanf(__TIME__, "%d:%d:%d", &h, &mi, &s);
    return gb_make_epoch(y, mo, d, h, mi, s);
}

/* ---------------- 串口配置 ---------------- */
static char    serBuf[128];
static uint8_t serLen = 0;

static void gb_info()
{
    Serial.printf("[gb] date=%s today=%u min link=%d queued=%d\n",
                  todayDate.c_str(), (unsigned)todayMin,
                  gb_net_link(), gb_store_queue_len());
    Serial.printf("[gb] ssid=%s child=%s kids=%d\n",
                  gb_store_str("ssid", "").c_str(), gb_store_str("child", "").c_str(),
                  gb_net_kid_count());
    time_t sh = gb_now() + 8 * 3600;
    struct tm tm3;
    gmtime_r(&sh, &tm3);
    Serial.printf("[gb] now=%04d-%02d-%02d %02d:%02d state=%s\n",
                  tm3.tm_year + 1900, tm3.tm_mon + 1, tm3.tm_mday, tm3.tm_hour, tm3.tm_min,
                  st == ST_RUN ? "RUN" : st == ST_PAUSE ? "PAUSE" : st == ST_RESULT ? "RESULT" : "IDLE");
}

static void scan_i2c();

static void gb_handle_serial(String line)
{
    line.trim();
    if (!line.length()) return;

    if (line.startsWith("wifi ")) {
        String rest = line.substring(5);
        int bar = rest.indexOf('|');
        if (bar < 0) { Serial.println("[gb] usage: wifi <SSID>|<password>"); return; }
        String ssid = rest.substring(0, bar); ssid.trim();
        String pass = rest.substring(bar + 1); pass.trim();
        gb_store_set("ssid", ssid);
        gb_store_set("pass", pass);
        Serial.printf("[gb] saved wifi ssid=%s, rebooting...\n", ssid.c_str());
        delay(300);
        ESP.restart();
    } else if (line.startsWith("time ")) {
        int y = 0, mo = 0, d = 0, h = 0, mi = 0;
        if (sscanf(line.c_str() + 5, "%d-%d-%d %d:%d", &y, &mo, &d, &h, &mi) == 5) {
            time_t t = gb_make_epoch(y, mo, d, h, mi, 0);
            gb_set_time(t);
            gb_rtc_write(t);
            char dd[16]; gb_fmt_date(t, dd, sizeof(dd));
            todayDate = dd;
            GbDayInfo info = gb_store_day();
            todayMin = (info.date == todayDate) ? info.minutes : 0;
            Serial.printf("[gb] time set -> %s %02d:%02d\n", dd, h, mi);
        } else {
            Serial.println("[gb] usage: time 2026-12-10 21:30");
        }
    } else if (line.startsWith("sim ")) {
        /* 调试用：不按物理键也走一遍「记账 + 上报」，验证链路 */
        int m = line.substring(4).toInt();
        if (m <= 0 || m > 600) { Serial.println("[gb] usage: sim 12"); return; }
        char d[16]; gb_fmt_date(gb_now(), d, sizeof(d));
        todayDate = d;
        GbDayInfo info = gb_store_day_add((uint16_t)m, d);
        todayMin = info.minutes;
        gb_net_publish((uint16_t)m, String("sim ") + m + "min");
        Serial.printf("[gb] sim %d min -> today %u\n", m, (unsigned)todayMin);
    } else if (line.startsWith("act ")) {
        /* 对应电脑端活动 ID，默认 act_homework（写作业） */
        String a = line.substring(4); a.trim();
        if (a.length()) { gb_store_set("act", a); Serial.println("[gb] activity saved"); }
    } else if (line.startsWith("token ")) {
        /* 调试/预置：直接写入电脑端下发的令牌，省掉握手 */
        String t = line.substring(6); t.trim();
        if (t.length()) { gb_store_set("token", t); Serial.println("[gb] token saved"); }
    } else if (line.startsWith("code ")) {
        String c = line.substring(5); c.trim();
        if (c.length() == 6) { gb_store_set("code", c); Serial.println("[gb] pair code saved"); }
        else Serial.println("[gb] usage: code 123456 (6 digits)");
    } else if (line.startsWith("child ")) {
        gb_store_set("child", line.substring(6));
        Serial.println("[gb] child saved");
    } else if (line.startsWith("tap ")) {
        /* 调试用：模拟点屏幕按钮，0=左键（开始/暂停/继续） 1=右键（结束） */
        int k = line.substring(4).toInt();
        if (k == 0) { uiAction = GB_ACT_TOGGLE; Serial.println("[gb] tap START/PAUSE"); }
        else if (k == 1) { uiAction = GB_ACT_FINISH; Serial.println("[gb] tap DONE"); }
        else if (k == 2) { uiAction = GB_ACT_SWITCH_KID; Serial.println("[gb] tap SWITCH KID"); }
        else Serial.println("[gb] usage: tap 0 | tap 1 | tap 2");
    } else if (line == "kids") {
        int n = gb_net_kid_count();
        Serial.printf("[gb] %d 个孩子，当前 %s\n", n, gb_net_child());
        for (int i = 0; i < n; i++) {
            Serial.printf("  [%d] %s  %s\n", i, gb_net_kid_name(i), gb_net_kid_id(i));
        }
    } else if (line.startsWith("kid ")) {
        int i = line.substring(4).toInt();
        if (i >= 0 && i < gb_net_kid_count()) {
            gb_net_kid_select(String(gb_net_kid_id(i)), String(gb_net_kid_name(i)));
        } else {
            Serial.println("[gb] usage: kid 0 (先敲 kids 看编号)");
        }
    } else if (line == "read") {
        Serial.println("[gb] 打开阅读页");
        gb_read_open();
    } else if (line == "nx") {
        gb_read_next();
    } else if (line == "pv") {
        gb_read_prev();
    } else if (line == "rdone") {
        if (gb_read_active()) {
            gb_read_done();
            st = ST_RESULT; resultAtMs = millis() + GB_RESULT_HOLD_MS;
            snprintf(msgBuf, sizeof(msgBuf), "读书 %u 分钟，已记到亲子阅读",
                     (unsigned)gb_read_last_minutes());
            Serial.printf("[gb] 阅读打卡完成 %u 分钟\n", (unsigned)gb_read_last_minutes());
        } else {
            Serial.println("[gb] 现在不在阅读页");
        }
    } else if (line == "ap") {
        Serial.println("[gb] 进入配网模式（热点 GrowBuddy-xxxx）");
        gb_prov_start();
    } else if (line == "ph") {
        photo_open();
    } else if (line == "phn") {
        photo_step(1);
    } else if (line == "php") {
        photo_step(-1);
    } else if (line == "phc") {
        photo_close();
    } else if (line == "phl") {
        gb_photo_begin();
        gb_photo_report();
    } else if (line == "pht") {
        photoOpen = true;
        if (gb_photo_show_test()) gb_ui_photo_show(gb_photo_dsc(), 1, 1, "内置测试图");
        else Serial.printf("[gb] 测试图失败 %s\n", gb_photo_err());
    } else if (line == "phd") {
        gb_photo_dump_ascii();
    } else if (line == "env") {
        gb_sensor_poll();
        Serial.printf("[gb] 温湿度 %s (%.1fC %.1f%%) ok=%d\n",
                      gb_sensor_text(), gb_sensor_temp(), gb_sensor_humi(), (int)gb_sensor_valid());
    } else if (line == "beep") {
        gb_sound_ok();
        Serial.printf("[gb] beep %s\n", gb_sound_ready() ? "ok" : "音频没起来");
    } else if (line == "beep1") {
        gb_sound_ding();
        Serial.printf("[gb] ding %s\n", gb_sound_ready() ? "ok" : "音频没起来");
    } else if (line == "scan") {
        scan_i2c();
    } else if (line == "pins") {
        Serial.printf("[gb] SDA(13)=%d SCL(14)=%d\n",
                      gpio_get_level(GPIO_NUM_13), gpio_get_level(GPIO_NUM_14));
    } else if (line == "reboot") {
        Serial.println("[gb] reboot");
        delay(100);
        ESP.restart();
    } else if (line == "info") {
        gb_info();
    } else if (line == "help" || line == "?") {
        Serial.println("[gb] wifi <SSID>|<password>   ap   reboot   time 2026-12-10 21:30   kid N   kids   info");
        Serial.println("[gb] read/nx/pv/rdone   ph/phn/php/phc/phl（照片）   env（温湿度）   beep/beep1（提示音）");
    } else {
        Serial.printf("[gb] unknown: %s (try help)\n", line.c_str());
    }
}

static void gb_poll_serial()
{
    while (Serial.available()) {
        char c = (char)Serial.read();
        if (c == '\r') continue;
        if (c == '\n') {
            serBuf[serLen] = 0;
            if (serLen) gb_handle_serial(String(serBuf));
            serLen = 0;
            continue;
        }
        if (serLen < sizeof(serBuf) - 1) serBuf[serLen++] = c;
    }
}

/* 切下一个孩子：列表来自电脑端 /children，切完立刻按新孩子拉 /state */
static void switch_next_kid()
{
    int n = gb_net_kid_count();
    if (n <= 1) {
        Serial.printf("[gb] 只有 %d 个孩子，不切\n", n);
        return;
    }
    const char* cur = gb_net_child();
    int idx = -1;
    for (int i = 0; i < n; i++) {
        if (strcmp(gb_net_kid_name(i), cur ? cur : "") == 0) { idx = i; break; }
    }
    int next = (idx + 1) % n;
    /* 计时中换人容易记错账：先把这一段按当前孩子结算掉，再切 */
    bool wasRunning = (st == ST_RUN || st == ST_PAUSE);
    if (wasRunning) finish_segment(millis());
    gb_net_kid_select(String(gb_net_kid_id(next)), String(gb_net_kid_name(next)));
    if (!wasRunning) snprintf(msgBuf, sizeof(msgBuf), "已切到 %s", gb_net_kid_name(next));
}

/* ---------------- 生命周期 ---------------- */
static void on_ui_action(int code)
{
    uiAction = code;
}

/* 起屏：不用 example_screen_begin，因为它把 LVGL 任务的 max_sleep 定死成 20ms、
   优先级 5。这里改成 5ms / 6，触摸和刷帧都更跟手；返回时保持「已上锁」语义。 */
/* 冷启动（拔插电源）时 CST836U 触摸还没上电完毕，这时 I2C 探测会超时；
   而 BSP 的 bsp_display_indev_init 里是 BSP_ERROR_CHECK_RETURN_NULL(bsp_touch_new(...))，
   探测失败直接 abort → 复位 → 再 abort，屏上看到的就是"一直闪"。
   所以起显示之前先等它应答，等不到就干净地重启一次再来。 */
static bool s_noTouch = false;

/* 扫一遍 I2C：0x15 触摸、0x51 PCF85063 RTC、0x70 SHTC3、0x18 ES8311。
   用来区分"只有触摸掉了"还是"整条 I2C 都不通"。 */
static void scan_i2c()
{
    /* 先把 SDA/SCL 当普通输入口读一次电平（必须在 I2C 初始化前做）：
       两根线都被外部上拉，正常应该都是 1；读到 0 说明线被拉死/短路。 */
    gpio_config_t io = {};
    io.pin_bit_mask = (1ULL << GPIO_NUM_13) | (1ULL << GPIO_NUM_14);
    io.mode         = GPIO_MODE_INPUT;
    io.pull_up_en   = GPIO_PULLUP_ENABLE;
    io.pull_down_en = GPIO_PULLDOWN_DISABLE;
    io.intr_type    = GPIO_INTR_DISABLE;
    gpio_config(&io);
    delay(5);
    Serial.printf("[gb] 空闲电平 SDA(13)=%d SCL(14)=%d\n",
                  gpio_get_level(GPIO_NUM_13), gpio_get_level(GPIO_NUM_14));

    if (bsp_i2c_init() != ESP_OK) { Serial.println("[gb] I2C 初始化失败"); return; }
    i2c_master_bus_handle_t bus = bsp_i2c_get_handle();
    if (!bus) { Serial.println("[gb] 拿不到 I2C 句柄"); return; }

    struct { uint8_t a; const char* n; } devs[] = {
        {0x15, "CST836U触摸"}, {0x51, "PCF85063RTC"}, {0x70, "SHTC3温湿度"}, {0x18, "ES8311音频"},
    };
    int alive = 0;
    for (auto& d : devs) {
        bool ok = i2c_master_probe(bus, d.a, 100) == ESP_OK;
        if (ok) alive++;
        Serial.printf("[gb] I2C 0x%02X %-12s %s\n", d.a, d.n, ok ? "OK" : "无应答");
    }
    /* 没一个应答就全地址扫一遍，看看是不是地址变了 */
    if (alive == 0) {
        Serial.println("[gb] 已知地址全无应答，开始全地址扫描");
        for (uint8_t a = 0x08; a <= 0x77; a++) {
            if (i2c_master_probe(bus, a, 20) == ESP_OK)
                Serial.printf("[gb]   ↑ 发现设备 0x%02X\n", a);
        }
        Serial.println("[gb] 全地址扫描结束");
    }
}

/* 等触摸芯片上电应答：等不到也不再重启（重启只会让设备永远进不去），
   改成无触摸模式继续跑，屏幕和侧键照常可用。 */
static bool wait_touch_ready(uint32_t timeoutMs)
{
    i2c_master_bus_handle_t bus = bsp_i2c_get_handle();
    if (!bus) return false;

    uint32_t t0 = millis();
    while (i2c_master_probe(bus, 0x15, 100) != ESP_OK) {
        if (millis() - t0 > timeoutMs) {
            Serial.printf("[gb] 触摸 %lums 无应答，转入无触摸模式\n", (unsigned long)timeoutMs);
            return false;
        }
        delay(30);
    }
    Serial.printf("[gb] 触摸就绪 用时 %lums\n", (unsigned long)(millis() - t0));
    return true;
}

static void gb_display_begin()
{
    scan_i2c();
    bool touchOk = wait_touch_ready(2000);

    bsp_display_cfg_t cfg = {
        .lvgl_port_cfg = ESP_LVGL_PORT_INIT_CONFIG(),
        .buffer_size   = 0,
        .double_buffer = false,
        .flags = {
            .buff_dma    = false,
            .buff_spiram = true,
        },
    };
    cfg.lvgl_port_cfg.task_priority     = 6;      /* 高于 gb 任务的 2，刷新能抢占 */
    cfg.lvgl_port_cfg.task_stack        = 12288;
    cfg.lvgl_port_cfg.task_affinity     = 1;
    cfg.lvgl_port_cfg.task_max_sleep_ms = 5;      /* 原来是 20：点一下最多白等 20ms */
    cfg.lvgl_port_cfg.timer_period_ms   = 2;      /* 触摸采样更密 */

    lv_display_t* disp = bsp_display_start_with_config(&cfg);
    /* 触摸挂了时 start_with_config 会在 indev 那步返回 NULL，但 LCD 和 LVGL 已经起来了，
       界面照样能用，所以这里按 lv_screen_active() 判断成没成功 */
    if (!disp && !lv_screen_active()) {
        Serial.println("[gb] 显示初始化失败，5 秒后重启");
        delay(5000);
        ESP.restart();
    }
    if (!bsp_display_lock(UINT32_MAX)) return;
    lv_obj_t* scr = lv_screen_active();
    if (!scr) {
        Serial.println("[gb] 没有活动屏幕");
        return;
    }
    lv_obj_remove_style_all(scr);
    lv_obj_set_style_bg_color(scr, lv_color_white(), 0);
    lv_obj_set_style_bg_opa(scr, LV_OPA_COVER, 0);
    lv_obj_set_style_text_color(scr, lv_color_black(), 0);
    lv_obj_remove_flag(scr, LV_OBJ_FLAG_SCROLLABLE);

    s_noTouch = !touchOk || bsp_display_get_input_dev() == nullptr;
    Serial.printf("[gb] 显示就绪，触摸%s\n", s_noTouch ? "不可用（侧键操作）" : "可用");
}

void gb_app_setup()
{
    gb_store_begin();

    /* 显示 + 界面：gb_display_begin 起来时是上锁状态，建完界面再解锁 */
    gb_display_begin();
    gb_ui_set_action_cb(on_ui_action);
    gb_ui_begin();
    if (s_noTouch) flash_msg("触摸没反应，用侧键开始结束");
    bsp_display_unlock();

    /* 按键 */
    bsp_user_button_init();
    bsp_button_test_init();
    lastPressCount = bsp_user_button_get_press_count();

    /* 电池 */
    bsp_battery_init();

    /* RTC：读得到就用，读到的年份离谱（没被对过时）就用编译时间兜底 */
    if (pcf_init() == ESP_OK) {
        bsp_sensor_datetime_t dt;
        if (bsp_sensor_read_datetime(&dt) == ESP_OK) {
            time_t t = gb_make_epoch(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second);
            /* 固件一定比它自己的运行时刻早，所以 RTC 明显早于编译时间 = 没被对过 */
            time_t bt = gb_build_time();
            if (t < bt - 86400 || t > bt + 86400) {
                t = bt;
                gb_rtc_write(t);
                Serial.println("[gb] RTC not set, seeded from build time");
            }
            gb_set_time(t);
            {
                /* 打印“实际生效”的时间，避免把 RTC 里的旧值当成结果看 */
                time_t sh = t + 8 * 3600;
                struct tm tm2;
                gmtime_r(&sh, &tm2);
                Serial.printf("[gb] RTC 生效 %04d-%02d-%02d %02d:%02d\n",
                              tm2.tm_year + 1900, tm2.tm_mon + 1, tm2.tm_mday, tm2.tm_hour, tm2.tm_min);
            }
        }
    } else {
        time_t t = gb_build_time();
        gb_set_time(t);
        Serial.println("[gb] RTC init failed, using build time");
    }

    /* 今日账本 */
    char d[16]; gb_fmt_date(gb_now(), d, sizeof(d));
    todayDate = d;
    GbDayInfo info = gb_store_day();
    todayMin = (info.date == todayDate || info.date.length() == 0) ? info.minutes : 0;

    gb_net_begin();

    /* 温湿度 + 提示音：都只在这条主循环线程里用，不碰 GUI 锁 */
    gb_sensor_begin();
    gb_sound_begin();
    gb_sensor_poll();

    /* 没存过 WiFi 就直接进配网模式：手机连热点填一次，以后不用再插电脑 */
    if (gb_store_str("ssid", "").length() == 0) {
        Serial.println("[gb] 没有 WiFi 配置，进入配网模式");
        gb_prov_start();
    }

    Serial.printf("[gb] ready  today=%s  %u min  queued=%d\n",
                  todayDate.c_str(), (unsigned)todayMin, gb_store_queue_len());
}

void gb_app_poll()
{
    uint32_t now = millis();

    /* 计时：只在 RUN 时累加 */
    if (st == ST_RUN) {
        segAccumMs += (now - lastTickMs);
    }
    lastTickMs = now;

    /* 屏幕按钮先消费：放到网络轮询前面，免得一次 /state 请求把点击压住几十毫秒 */
    int act = uiAction;
    if (act != GB_ACT_NONE) {
        uiAction = GB_ACT_NONE;
        if (act == GB_ACT_TOGGLE) {
            on_short_press();
        } else if (act == GB_ACT_FINISH) {
            if (st == ST_RUN || st == ST_PAUSE) finish_segment(now);
            else if (st == ST_RESULT) { st = ST_IDLE; msgBuf[0] = 0; segMin = 0; }
        } else if (act == GB_ACT_SWITCH_KID) {
            switch_next_kid();
        } else if (act == GB_ACT_READ_OPEN) {
            gb_read_open();
        } else if (act == GB_ACT_READ_PREV) {
            gb_read_prev();
        } else if (act == GB_ACT_READ_NEXT) {
            gb_read_next();
        } else if (act == GB_ACT_READ_DONE) {
            if (gb_read_active()) {
                gb_read_done();
                st = ST_RESULT;
                resultAtMs = now + GB_RESULT_HOLD_MS;
                gb_sound_ding();
                snprintf(msgBuf, sizeof(msgBuf), "读书 %u 分钟，已记到亲子阅读",
                         (unsigned)gb_read_last_minutes());
            }
        } else if (act == GB_ACT_READ_EXIT) {
            gb_read_close();
        } else if (act == GB_ACT_PHOTO_OPEN) {
            photo_open();
        } else if (act == GB_ACT_PHOTO_PREV) {
            photo_step(-1);
        } else if (act == GB_ACT_PHOTO_NEXT) {
            photo_step(1);
        } else if (act == GB_ACT_PHOTO_EXIT) {
            photo_close();
        }
        lastRenderMs = 0;      /* 强制这一帧立刻画，别等 400ms 节流窗口 */
        render(now);
    }

    gb_poll_serial();
    gb_sensor_poll();

    /* 配网模式：只跑网页，不碰局域网那套 */
    if (gb_prov_active()) {
        gb_prov_poll();
    } else {
        gb_net_poll();

        /* 存过 WiFi 但 20 秒还连不上（改过密码/换路由器）：自动进配网 */
        static bool provTried = false;
        if (!provTried && now > 20000 && WiFi.status() != WL_CONNECTED &&
            gb_store_str("ssid", "").length()) {
            provTried = true;
            Serial.println("[gb] WiFi 连不上，进配网模式");
            gb_prov_start();
        }
    }

    /* 电脑给了时间就跟它对齐（差 90 秒以上才改，避免来回抖） */
    if (gb_net_has_time()) {
        time_t srv = (time_t)gb_net_time();
        if (!tValid || labs((long)(gb_now() - srv)) > 90) {
            gb_set_time(srv);
            gb_rtc_write(srv);
        }
    }

    poll_buttons(now);

    if (st == ST_RESULT && (int32_t)(now - resultAtMs) >= 0) {
        st = ST_IDLE;
        msgBuf[0] = 0;
        segMin = 0;
    }

    /* 临时提示（照片页报错之类）到时自己消失 */
    if (msgClearMs && (int32_t)(now - msgClearMs) >= 0 && st == ST_IDLE) {
        msgClearMs = 0;
        msgBuf[0] = 0;
        lastRenderMs = 0;
    }

    if (now - lastBattMs > 10000) {
        lastBattMs = now;
        bsp_battery_info_t bi;
        if (bsp_battery_get_info(&bi) == ESP_OK) battPct = bi.percent;
    }

    render(now);
}
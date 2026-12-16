#include "gb_read.h"
#include <Arduino.h>

#include "gb_net.h"
#include "gb_ui.h"

#define GB_READ_MAX_ITEMS 8

static bool     active    = false;
static int      itemN     = 0;
static int      itemIdx   = 0;
static String   itemId[GB_READ_MAX_ITEMS];
static String   itemTitle[GB_READ_MAX_ITEMS];
static int      itemPageN[GB_READ_MAX_ITEMS];

/* 一篇文章的所有页一次取回存内存（≤8 屏 ≈ 6KB），翻页就纯本地换内容，
   不再每点一次按钮等一次网络——之前点一下就卡几百毫秒到 2 秒。 */
static String   pageText[GB_READ_MAX_ITEMS];
static int      pageTotal = 0;

static int      curPage   = 1;
static String   curTitle;
static String   curText;

static uint32_t readStartMs = 0;
static uint32_t readAccumMs = 0;

static uint16_t lastMin   = 0;
static String   lastTitle;

/* ---------- 极简 JSON 取值（电脑端已把引号和反斜杠换掉，直接找结束引号即可） ---------- */
static String pickStr(const String& s, const char* key)
{
    String k = String("\"") + key + "\":\"";
    int i = s.indexOf(k);
    if (i < 0) return "";
    int start = i + k.length();
    int end = s.indexOf('"', start);
    if (end < 0) return "";
    return s.substring(start, end);
}

static int pickInt(const String& s, const char* key)
{
    String k = String("\"") + key + "\":";
    int i = s.indexOf(k);
    if (i < 0) return -1;
    String rest = s.substring(i + k.length());
    rest.trim();
    return rest.toInt();
}

/* 电脑端把换行写成 \n 两个字面字符，这里翻译回真换行 */
static void unescapeNl(String& s)
{
    s.replace("\\n", "\n");
    s.replace("\\r", "");
}

static void showPage()
{
    gb_ui_read_show(curTitle.c_str(), curText.c_str(), curPage, pageTotal);
}

static void showNotice(const char* title, const char* body)
{
    curTitle  = title;
    curText   = body;
    pageTotal = 1;
    curPage   = 1;
    gb_ui_read_show(curTitle.c_str(), curText.c_str(), 1, 1);
}

/* 把一篇的所有页装进内存：打开文章时一次性完成，翻页不再走网络 */
static bool loadArticle(int idx)
{
    if (idx < 0 || idx >= itemN) return false;
    pageTotal = 0;
    String body;
    if (!gb_net_get("/content/item?id=" + itemId[idx] + "&p=1", body)) {
        Serial.printf("[gb] /content/item 失败 id=%s\n", itemId[idx].c_str());
        return false;
    }
    int total = pickInt(body, "total");
    if (total < 1) total = 1;
    if (total > GB_READ_MAX_ITEMS) total = GB_READ_MAX_ITEMS;

    String title = pickStr(body, "title");
    if (title.length()) curTitle = title;
    pageText[0] = pickStr(body, "text");
    unescapeNl(pageText[0]);

    for (int p = 2; p <= total; p++) {
        String b;
        if (!gb_net_get("/content/item?id=" + itemId[idx] + "&p=" + String(p), b)) {
            total = p - 1;      /* 取不到的页不硬撑，按已取到的算 */
            break;
        }
        pageText[p - 1] = pickStr(b, "text");
        unescapeNl(pageText[p - 1]);
    }
    pageTotal = total;
    itemIdx   = idx;
    return true;
}

static bool loadList()
{
    String body;
    if (!gb_net_get("/content/list", body)) {
        Serial.println("[gb] /content/list 失败");
        return false;
    }
    itemN = 0;
    int pos = 0;
    while (itemN < GB_READ_MAX_ITEMS) {
        int ii = body.indexOf("\"id\":\"", pos);
        if (ii < 0) break;
        int idStart = ii + 6;
        int idEnd = body.indexOf('"', idStart);
        if (idEnd < 0) break;
        int ti = body.indexOf("\"title\":\"", idEnd);
        if (ti < 0) break;
        int tStart = ti + 9;
        int tEnd = body.indexOf('"', tStart);
        if (tEnd < 0) break;
        int pi = body.indexOf("\"pages\":", tEnd);
        int pages = 1;
        if (pi >= 0) pages = body.substring(pi + 8).toInt();
        if (pages < 1) pages = 1;

        itemId[itemN]    = body.substring(idStart, idEnd);
        itemTitle[itemN] = body.substring(tStart, tEnd);
        itemPageN[itemN] = pages;
        itemN++;
        pos = tEnd + 1;
    }
    return itemN > 0;
}

bool gb_read_active() { return active; }
uint16_t gb_read_last_minutes() { return lastMin; }
const char* gb_read_last_title() { return lastTitle.c_str(); }

void gb_read_open()
{
    if (active) return;
    active      = true;
    readStartMs = millis();
    readAccumMs = 0;
    itemIdx     = 0;

    if (gb_net_link() != GB_LINK_PAIRED) {
        showNotice("阅读", "还没连上电脑端\n先点「返回」");
        return;
    }
    /* 先给个即时反馈：取文章要走网络，别让这一下看起来像没点到 */
    showNotice("阅读", "正在取文章...");
    if (!loadList()) {
        showNotice("阅读", "没取到文章\n请家长在电脑端添加");
        return;
    }
    if (!loadArticle(0)) {
        showNotice("阅读", "这篇文章取不下来\n点「返回」重试");
        return;
    }
    curPage = 1;
    curText = pageText[0];
    Serial.printf("[gb] 阅读《%s》 共 %d 页（已全部缓存）\n", curTitle.c_str(), pageTotal);
    showPage();
}

void gb_read_prev()
{
    if (!active || curPage <= 1) return;
    curPage -= 1;
    curText = pageText[curPage - 1];
    showPage();
}

void gb_read_next()
{
    if (!active) return;
    if (curPage < pageTotal) {
        curPage += 1;
        curText = pageText[curPage - 1];
        showPage();
        return;
    }
    /* 最后一页：翻下一篇，这是唯一会再走网络的地方 */
    if (itemIdx + 1 < itemN && loadArticle(itemIdx + 1)) {
        curPage = 1;
        curText = pageText[0];
        Serial.printf("[gb] 下一篇《%s》 共 %d 页\n", curTitle.c_str(), pageTotal);
        showPage();
    }
}

void gb_read_done()
{
    if (!active) return;
    uint32_t ms = readAccumMs + (millis() - readStartMs);
    uint32_t min = (ms + 30000) / 60000;      /* 四舍五入到分钟 */
    if (min < 1) min = 1;                     /* 真读完了就算 1 分钟，别记 0 */
    if (min > 600) min = 600;

    lastMin   = (uint16_t)min;
    lastTitle = curTitle;

    String note = String("read ") + curTitle;
    gb_net_publish_act(lastMin, note, "act_read");
    Serial.printf("[gb] 读完《%s》 %u 分钟\n", curTitle.c_str(), (unsigned)lastMin);

    active = false;
    gb_ui_read_hide();
}

void gb_read_close()
{
    if (!active) return;
    active = false;
    gb_ui_read_hide();
    Serial.println("[gb] 退出阅读");
}
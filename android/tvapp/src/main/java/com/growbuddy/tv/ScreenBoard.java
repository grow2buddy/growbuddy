package com.growbuddy.tv;

import android.content.Context;
import android.graphics.Outline;
import android.graphics.drawable.GradientDrawable;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 「今日打卡」—— 严格照着投屏 src/tv/screens/TodayScreen.tsx 重做的原生版。
 * 所有尺寸都用 Ui.vm(v) 从 CSS 的 vmin 换算（1080p 下 1vmin = 5.4dp），
 * 这样字号、圆角、间距和投屏是同一套数，不是「小一号的手感」。
 *
 * 结构：
 *   tb-head  家庭频道 / 问候标题 / 日期        + 右侧三枚数字胶囊
 *   tb-body  左栏 30vmin（全家 / 近 7 天 / 今日看点）
 *            右栏孩子卡（顶边 accent 粗条 + 头像区 + 环 + 任务小卡 + 虚线页脚）
 *   tb-quote 今日一句通栏
 *   timer    倒计时深色条（有才出现）
 */
final class ScreenBoard {

    private ScreenBoard() {}

    /** 首页四格快照被点开时回调：由 MainActivity 切到对应频道 */
    interface OnModuleClick {
        void onModuleClick(String key);
    }

    static View build(Context ctx, JSONObject data) {
        return build(ctx, data, null);
    }

    static View build(Context ctx, JSONObject data, final OnModuleClick onClick) {
        LinearLayout root = Ui.col(ctx);
        root.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        JSONObject family = data.optJSONObject("family");
        JSONArray children = data.optJSONArray("children");
        int childCount = children == null ? 0 : children.length();
        boolean familyReady = family != null && family.optInt("total") > 0;

        // ---------- tb-head ----------
        if (familyReady) {
            LinearLayout head = head(ctx, data, family, childCount);
            LinearLayout.LayoutParams headParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            headParams.setMargins(0, 0, 0, Ui.dp(ctx, Ui.vm(1.05f)));
            root.addView(head, headParams);
        }

        // ---------- 全家快照：学习 / 亲子点亮 / 成长看板 / 作品展厅 ----------
        JSONArray modules = data.optJSONArray("modules");
        if (modules != null && modules.length() > 0) {
            LinearLayout.LayoutParams moduleParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(11.4f)));
            moduleParams.setMargins(0, 0, 0, Ui.dp(ctx, Ui.vm(1.05f)));
            root.addView(moduleStrip(ctx, modules, onClick), moduleParams);
        }

        // ---------- 主体 ----------
        if (childCount == 0) {
            root.addView(emptyState(ctx), new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        } else {
            LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            root.addView(body(ctx, data, family, children, childCount), bodyParams);
        }

        // ---------- tb-quote ----------
        JSONObject quote = data.optJSONObject("quote");
        String quoteText = quote == null ? "" : quote.optString("text");
        if (!quoteText.isEmpty()) {
            LinearLayout.LayoutParams quoteParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(6.4f)));
            quoteParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.05f)), 0, 0);
            root.addView(quoteBar(ctx, quoteText, quote.optString("source")), quoteParams);
        }

        // ---------- 计时条 ----------
        JSONArray timers = data.optJSONArray("timers");
        if (timers != null && timers.length() > 0) {
            LinearLayout.LayoutParams timerParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(6.2f)));
            timerParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.05f)), 0, 0);
            root.addView(timerBar(ctx, timers), timerParams);
        }
        return root;
    }

    // ================= 页头 =================

    private static LinearLayout head(Context ctx, JSONObject data, JSONObject family, int childCount) {
        LinearLayout head = Ui.row(ctx);
        head.setGravity(Gravity.BOTTOM);

        LinearLayout left = Ui.col(ctx);
        // kicker 做成一枚小胶囊，比裸文字更像「栏目名」，也让页头左上角有个明确的起点
        LinearLayout kicker = Ui.row(ctx);
        kicker.setGravity(Gravity.CENTER_VERTICAL);
        kicker.setBackground(Ui.box(0xFFFFF1E1, Ui.vm(1.1f), 0x59F97316, 1.6f, ctx));
        kicker.setPadding(Ui.dp(ctx, Ui.vm(0.72f)), Ui.dp(ctx, Ui.vm(0.3f)),
                Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.3f)));
        View kickerDot = new View(ctx);
        GradientDrawable dotBg = new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        dotBg.setColor(Ui.CORAL);
        kickerDot.setBackground(dotBg);
        int dotSize = Ui.dp(ctx, Ui.vm(0.62f));
        LinearLayout.LayoutParams dotParams = new LinearLayout.LayoutParams(dotSize, dotSize);
        dotParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.55f)), 0);
        kicker.addView(kickerDot, dotParams);
        TextView kickerText = Ui.text(ctx, "家庭频道 · 今日现场", Ui.vm(1.02f), 0xFFA9611A, true);
        kickerText.setLetterSpacing(0.08f);
        kicker.addView(kickerText);
        left.addView(kicker, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        String hello = greeting();
        // 主句独立成行、只留一句话：大小两种字号挤在一行里会临时换行，读着很突兀
        TextView title = Ui.text(ctx, "今天也在长大", Ui.vm(3.3f), Ui.INK, false);
        title.setTypeface(Ui.roundedTypeface(ctx));
        title.setSingleLine(true);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
        left.addView(title, titleParams);

        String date = data.optString("dateLabel");
        String weekday = data.optString("weekdayLabel");
        int extra = Math.max(0, data.optInt("totalChildren") - childCount);
        // 问候像一句旁白，和日期并到同一行，页头只剩「一句主句 + 一行旁白」
        StringBuilder sub = new StringBuilder(hello);
        if (!date.isEmpty()) sub.append(" · ").append(date);
        if (!weekday.isEmpty()) sub.append(" · ").append(weekday);
        if (extra > 0) sub.append(" · 另有 ").append(extra).append(" 位宝贝");
        if (sub.length() > 0) {
            TextView subView = Ui.text(ctx, sub.toString(), Ui.vm(1.4f), 0xFF8A6A50, false);
            LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            subParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
            left.addView(subView, subParams);
        }
        head.addView(left, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // 右侧三枚 glance：大号数字 + 一行小字，白色半透明胶囊
        LinearLayout glance = Ui.row(ctx);
        int gap = Ui.dp(ctx, Ui.vm(0.7f));
        glance.addView(glancePill(ctx, String.valueOf(family.optInt("weekCheckins")), "本周打卡"));
        glance.addView(glancePill(ctx, String.valueOf(family.optInt("workCount")), "件作品"));
        glance.addView(glancePill(ctx, String.valueOf(family.optInt("recordingCount")), "段录屏"));
        for (int i = 1; i < glance.getChildCount(); i++) {
            LinearLayout.LayoutParams params = (LinearLayout.LayoutParams)
                    glance.getChildAt(i).getLayoutParams();
            params.setMargins(gap, 0, 0, 0);
            glance.getChildAt(i).setLayoutParams(params);
        }
        LinearLayout.LayoutParams glanceParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        glanceParams.setMargins(Ui.dp(ctx, Ui.vm(2f)), 0, 0, Ui.dp(ctx, Ui.vm(0.3f)));
        head.addView(glance, glanceParams);

        // 最右边挂一只时钟：客厅看大屏，抬头能看到几点
        LinearLayout clock = clockPill(ctx);
        LinearLayout.LayoutParams clockParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clockParams.setMargins(Ui.dp(ctx, Ui.vm(0.85f)), 0, 0, Ui.dp(ctx, Ui.vm(0.3f)));
        head.addView(clock, clockParams);
        return head;
    }

    /** 页头时钟：HH:mm 走字 + 一行「现在」，和右边三枚统计胶囊同一套奶油牌 */
    private static LinearLayout clockPill(Context ctx) {
        LinearLayout pill = Ui.col(ctx);
        pill.setGravity(Gravity.CENTER_HORIZONTAL);
        GradientDrawable pillBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFFFFFF, 0xFFFFF4E0});
        pillBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.6f)));
        pillBg.setStroke(Math.max(2, Ui.dp(ctx, 1.8f)), Ui.INK_LINE);
        pill.setBackground(pillBg);
        pill.setElevation(Ui.dp(ctx, 1));
        pill.setPadding(Ui.dp(ctx, Ui.vm(1.35f)), Ui.dp(ctx, Ui.vm(0.55f)),
                Ui.dp(ctx, Ui.vm(1.35f)), Ui.dp(ctx, Ui.vm(0.6f)));

        TextView time = Ui.strong(ctx, MainActivity.clockText(), Ui.vm(2.15f), 0xFF402C1A);
        time.setGravity(Gravity.CENTER);
        time.setTag(MainActivity.CLOCK_TAG);
        Ui.tabular(time);
        pill.addView(time);

        TextView label = Ui.text(ctx, "现在", Ui.vm(0.92f), 0xFF7A6552, false);
        label.setGravity(Gravity.CENTER);
        label.setLetterSpacing(0.03f);
        label.setPadding(0, Ui.dp(ctx, Ui.vm(0.2f)), 0, 0);
        pill.addView(label);
        return pill;
    }

    private static LinearLayout glancePill(Context ctx, String value, String caption) {
        // 数字在上、说明在下：三枚并排时基线齐、宽度稳，不会被说明文字的长短带歪
        LinearLayout pill = Ui.col(ctx);
        pill.setGravity(Gravity.CENTER_HORIZONTAL);
        // 卡通皮肤：实白底 + 一圈深棕描边，像贴在卡上的小标签
        GradientDrawable pillBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFFFFFF, 0xFFFFF4E0});
        pillBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.6f)));
        pillBg.setStroke(Math.max(2, Ui.dp(ctx, 1.8f)), Ui.INK_LINE);
        pill.setBackground(pillBg);
        pill.setElevation(Ui.dp(ctx, 1));
        pill.setPadding(Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.55f)),
                Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.6f)));
        TextView number = Ui.strong(ctx, value, Ui.vm(2.05f), 0xFFB45309);
        number.setGravity(Gravity.CENTER);
        Ui.tabular(number);
        pill.addView(number);
        TextView label = Ui.text(ctx, caption, Ui.vm(0.92f), 0xFF7A6552, false);
        label.setGravity(Gravity.CENTER);
        label.setLetterSpacing(0.03f);
        label.setPadding(0, Ui.dp(ctx, Ui.vm(0.2f)), 0, 0);
        pill.addView(label);
        return pill;
    }

    // ================= 全家快照四格 =================

    /**
     * 首页一排四格：学习 / 亲子点亮 / 成长看板 / 作品展厅。
     * 每格一个主数字 + 一行副说明 + 可选细进度条，遥控器选中后按确认直接跳到该频道。
     */
    private static LinearLayout moduleStrip(Context ctx, JSONArray modules, final OnModuleClick onClick) {
        LinearLayout strip = Ui.row(ctx);
        strip.setGravity(Gravity.TOP);
        for (int i = 0; i < modules.length(); i++) {
            JSONObject module = modules.optJSONObject(i);
            if (module == null) continue;
            View tile = moduleTile(ctx, module, onClick);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
            if (i > 0) params.setMargins(Ui.dp(ctx, Ui.vm(1.1f)), 0, 0, 0);
            strip.addView(tile, params);
        }
        return strip;
    }

    /** 四格各自的识别色：学习蓝、史诗橙、成长绿、展厅紫，跟频道气质对上 */
    private static int moduleAccent(String key) {
        switch (key) {
            case "study":
                return Ui.BLUE;
            case "epic":
                return Ui.CORAL;
            case "growth":
                return Ui.GREEN;
            case "gallery":
                return Ui.VIOLET;
            default:
                return Ui.CORAL;
        }
    }

    private static View moduleTile(Context ctx, final JSONObject module, final OnModuleClick onClick) {
        float radius = Ui.vm(2.6f);
        String key = module.optString("key");
        int accent = moduleAccent(key);

        // 外壳：白卡 + 顶部一条识别色，和孩子卡片同一套「顶条」语言，整屏视觉才统一
        FrameLayout shell = new FrameLayout(ctx);
        shell.setBackground(cardShellBg(ctx, radius));
        shell.setElevation(Ui.dp(ctx, 7));
        Ui.warmShadow(shell);
        clipRound(shell, radius);

        LinearLayout tile = Ui.col(ctx);
        // 卡通皮肤把描边加粗到 2.6dp、圆角放大到 2.6vmin 后，卡的可用高度变少，
        // 上下内边距跟着收一点，否则底部那行说明会被圆角裁掉半截
        tile.setPadding(Ui.dp(ctx, Ui.vm(1.35f)), Ui.dp(ctx, Ui.vm(1.35f)),
                Ui.dp(ctx, Ui.vm(1.35f)), Ui.dp(ctx, Ui.vm(0.85f)));
        shell.addView(tile, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        View topBar = new View(ctx);
        // 顶条从实色渐变到淡出：一条平色横杠看着像贴上去的胶带，渐变才像卡片自己的色带
        GradientDrawable barBg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {accent, Ui.lighten(accent, 0.22f)});
        topBar.setBackground(barBg);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(1.05f)));
        barParams.gravity = Gravity.TOP;
        shell.addView(topBar, barParams);

        LinearLayout top = Ui.row(ctx);
        top.setGravity(Gravity.CENTER_VERTICAL);
        // 板块图标换成本地手绘贴纸（书、提灯、树苗尺子、画架），和整体绘本风一致
        View icon = Ui.moduleIcon(ctx, key, module.optString("emoji"), Ui.vm(3.1f), accent);
        int iconSize = Ui.dp(ctx, Ui.vm(Ui.moduleArt(key) != 0 ? 3.6f : 3.1f));
        top.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));
        TextView title = Ui.text(ctx, module.optString("title"), Ui.vm(1.08f), 0xFF7A5C44, true);
        title.setSingleLine(true);
        title.setLetterSpacing(0.01f);
        title.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), 0, Ui.dp(ctx, Ui.vm(0.5f)), 0);
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        // 右上角一枚小箭头，暗示「按确认能进去」
        TextView go = Ui.text(ctx, "›", Ui.vm(1.55f), Ui.alpha(accent, 0.8f), true);
        go.setSingleLine(true);
        top.addView(go);
        tile.addView(top, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView headline = Ui.strong(ctx, module.optString("headline"), Ui.vm(1.9f), Ui.mix(accent, 0xFF3D291B, 0.62f));
        headline.setSingleLine(true);
        headline.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams headlineParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        headlineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.35f)), 0, 0);
        tile.addView(headline, headlineParams);

        // 进度条紧跟数字，别沉到卡片底边：贴底会像一条画歪的分隔线
        if (module.has("progress")) {
            int percent = Math.max(0, Math.min(100, module.optInt("progress")));
            View bar = Ui.progress(ctx, percent / 100f, accent, 2.2f);
            LinearLayout.LayoutParams barParams2 = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, 2.2f));
            barParams2.setMargins(0, Ui.dp(ctx, Ui.vm(0.65f)), 0, 0);
            tile.addView(bar, barParams2);
        }

        String caption = module.optString("caption");
        if (!caption.isEmpty()) {
            TextView note = Ui.text(ctx, caption, Ui.vm(0.95f), 0xFF7A6552, false);
            note.setSingleLine(true);
            note.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            noteParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.22f)), 0, 0);
            tile.addView(note, noteParams);
        }

        Ui.focusable(shell, cardShellBg(ctx, radius),
                Ui.box(0xFFFFFDF9, radius, Ui.alpha(accent, 0.9f), 2.6f, ctx));
        shell.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                if (onClick != null && !module.optString("key").isEmpty()) {
                    onClick.onModuleClick(module.optString("key"));
                }
            }
        });
        return shell;
    }

    private static View emptyState(Context ctx) {
        LinearLayout box = Ui.col(ctx);
        box.setGravity(Gravity.CENTER);
        box.addView(Ui.emptyHero(ctx, "🌤️", "还没有孩子档案",
                "在电脑上添加孩子和打卡任务后，这里会自动出现今日看板。", Ui.CORAL, 1.4f));
        return box;
    }

    // ================= 主体 =================

    private static LinearLayout body(Context ctx, JSONObject data, JSONObject family,
                                     JSONArray children, int childCount) {
        LinearLayout body = Ui.row(ctx);

        // 左栏 30vmin，三张卡竖排
        LinearLayout rail = Ui.col(ctx);
        rail.addView(familyCard(ctx, family, childCount),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout.LayoutParams gapParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        gapParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.15f)), 0, 0);
        rail.addView(trendCard(ctx, family), gapParams);

        LinearLayout.LayoutParams hlParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        hlParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.15f)), 0, 0);
        rail.addView(highlightCard(ctx, family, data.optJSONArray("highlights")), hlParams);

        LinearLayout.LayoutParams railParams = new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(30f)), ViewGroup.LayoutParams.MATCH_PARENT);
        body.addView(rail, railParams);

        // 右栏：1/2/3 列，超过 3 个折成两排
        LinearLayout grid = Ui.col(ctx);
        LinearLayout.LayoutParams gridParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
        gridParams.setMargins(Ui.dp(ctx, Ui.vm(1.5f)), 0, 0, 0);
        body.addView(grid, gridParams);

        int perRow = Math.min(childCount, 3);
        int rows = (int) Math.ceil(childCount / (float) perRow);
        boolean solo = childCount == 1;
        for (int r = 0; r < rows; r++) {
            LinearLayout row = Ui.row(ctx);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            if (r > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.4f)), 0, 0);
            for (int c = 0; c < perRow; c++) {
                int index = r * perRow + c;
                if (index >= childCount) break;
                JSONObject child = children.optJSONObject(index);
                if (child == null) continue;
                View card = childCard(ctx, child, solo, childCount, index);
                LinearLayout.LayoutParams cardParams = new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                if (c > 0) cardParams.setMargins(Ui.dp(ctx, Ui.vm(1.4f)), 0, 0, 0);
                row.addView(card, cardParams);
            }
            grid.addView(row, rowParams);
        }
        return body;
    }

    // ================= 左栏三卡 =================

    private static LinearLayout familyCard(Context ctx, JSONObject family, int childCount) {
        LinearLayout card = cardBox(ctx, Ui.vm(1.45f), Ui.vm(1.55f), Ui.vm(2.3f));
        int total = family == null ? 0 : family.optInt("total");
        int done = family == null ? 0 : family.optInt("done");
        int percent = family == null ? 0 : family.optInt("percent");
        int left = Math.max(0, total - done);

        card.addView(headRow(ctx, "全家今日", childCount + " 位宝贝", Ui.vm(0.9f)));

        // 大号百分比：数字 6.4vmin，% 号 2.2vmin
        LinearLayout score = Ui.row(ctx);
        score.setGravity(Gravity.BOTTOM);
        score.addView(Ui.strong(ctx, String.valueOf(percent), Ui.vm(6.4f), 0xFF7C2D12));
        TextView mark = Ui.text(ctx, "%", Ui.vm(2.2f), 0xFFB28C6E, false);
        mark.setPadding(Ui.dp(ctx, Ui.vm(0.3f)), 0, 0, Ui.dp(ctx, Ui.vm(0.35f)));
        score.addView(mark);
        card.addView(score);

        LinearLayout side = Ui.row(ctx);
        side.setPadding(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
        side.addView(Ui.text(ctx, done + "/" + total + " 项已完成 · ", Ui.vm(1.34f), 0xFF8F7561, false));
        boolean allDone = left == 0 && total > 0;
        String tail = total == 0 ? "还没有打卡项目" : allDone ? "今天全部完成" : "还剩 " + left + " 项";
        side.addView(Ui.strong(ctx, tail, Ui.vm(1.34f), allDone ? 0xFF15803D : 0xFFB45309));
        card.addView(side);

        // 进度条 0.85vmin，橙到金
        LinearLayout track = Ui.row(ctx);
        track.setBackground(Ui.box(0xFFF6E8D6, Ui.vm(0.85f), ctx));
        View fill = new View(ctx);
        float ratio = Math.max(0f, Math.min(1f, percent / 100f));
        GradientDrawable fillBg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT, new int[] {0xFFFB923C, 0xFFFBBF24});
        fillBg.setCornerRadius(Ui.dp(ctx, Ui.vm(0.85f)));
        fill.setBackground(fillBg);
        track.addView(fill, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT,
                Math.max(0.001f, ratio)));
        if (ratio < 0.999f) {
            View rest = new View(ctx);
            track.addView(rest, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT,
                    Math.max(0.001f, 1f - ratio)));
        }
        LinearLayout.LayoutParams trackParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(0.85f)));
        trackParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
        card.addView(track, trackParams);

        // 2×2 KPI 网格
        LinearLayout kpiRow1 = kpiRow(ctx,
                family == null ? 0 : family.optInt("weekCheckins"), "本周打卡",
                family == null ? 0 : family.optInt("badgesToday"), "今日勋章");
        LinearLayout.LayoutParams kpiParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        kpiParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
        card.addView(kpiRow1, kpiParams);
        LinearLayout.LayoutParams kpiParams2 = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        kpiParams2.setMargins(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
        card.addView(kpiRow2(ctx,
                family == null ? 0 : family.optInt("longestStreak"), "最长连续",
                family == null ? 0 : family.optInt("workCount"), "作品总数"), kpiParams2);

        // 本周之星
        String starName = family == null ? "" : family.optString("topChildName");
        if (!starName.isEmpty()) {
            LinearLayout star = Ui.row(ctx);
            GradientDrawable starBg = new GradientDrawable(
                    GradientDrawable.Orientation.LEFT_RIGHT,
                    new int[] {0xD9FEF3C7, 0x9EFFF8EB});
            starBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.2f)));
            starBg.setStroke(Math.max(2, Ui.dp(ctx, 1.8f)), Ui.alpha(Ui.GOLD, 0.6f));
            star.setBackground(starBg);
            star.setPadding(Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.7f)),
                    Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.7f)));
            View avatar = Ui.avatar(ctx, family.optString("topChildAvatar"), Ui.vm(3.4f), Ui.GOLD);
            star.addView(avatar, new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(3.4f)), Ui.dp(ctx, Ui.vm(3.4f))));

            LinearLayout copy = Ui.col(ctx);
            copy.setPadding(Ui.dp(ctx, Ui.vm(0.8f)), 0, 0, 0);
            copy.addView(Ui.text(ctx, "本周之星", Ui.vm(0.95f), 0xFFA16207, false));
            copy.addView(Ui.strong(ctx, starName, Ui.vm(1.35f), 0xFF713F12));
            star.addView(copy, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            LinearLayout value = Ui.row(ctx);
            value.setGravity(Gravity.BOTTOM);
            value.addView(Ui.strong(ctx, String.valueOf(family.optInt("topChildCount")), Ui.vm(1.7f), 0xFF854D0E));
            TextView unit = Ui.text(ctx, "次", Ui.vm(1f), 0xFFA16207, false);
            unit.setPadding(Ui.dp(ctx, Ui.vm(0.3f)), 0, 0, Ui.dp(ctx, Ui.vm(0.3f)));
            value.addView(unit);
            star.addView(value);

            LinearLayout.LayoutParams starParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            starParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.9f)), 0, 0);
            card.addView(star, starParams);
        }
        return card;
    }

    private static LinearLayout kpiRow(Context ctx, int a, String aLabel, int b, String bLabel) {
        LinearLayout row = Ui.row(ctx);
        row.addView(kpiCell(ctx, a, aLabel), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        LinearLayout.LayoutParams bParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        bParams.setMargins(Ui.dp(ctx, Ui.vm(0.55f)), 0, 0, 0);
        row.addView(kpiCell(ctx, b, bLabel), bParams);
        return row;
    }

    private static LinearLayout kpiRow2(Context ctx, int a, String aLabel, int b, String bLabel) {
        return kpiRow(ctx, a, aLabel, b, bLabel);
    }

    private static LinearLayout kpiCell(Context ctx, int value, String label) {
        LinearLayout cell = Ui.col(ctx);
        GradientDrawable cellBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xE6FFFFFF, 0xC7FFF9F0});
        cellBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.5f)));
        cellBg.setStroke(Math.max(2, Ui.dp(ctx, 1.6f)), Ui.INK_LINE);
        cell.setBackground(cellBg);
        cell.setPadding(Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.62f)),
                Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.62f)));
        TextView number = Ui.strong(ctx, String.valueOf(value), Ui.vm(1.75f), 0xFF6B3C1E);
        Ui.tabular(number);
        cell.addView(number);
        TextView caption = Ui.text(ctx, label, Ui.vm(0.95f), 0xFF7A6552, false);
        caption.setSingleLine(true);
        cell.addView(caption);
        return cell;
    }

    private static LinearLayout trendCard(Context ctx, JSONObject family) {
        LinearLayout card = cardBox(ctx, Ui.vm(1.45f), Ui.vm(1.55f), Ui.vm(2.3f));
        JSONArray days = family == null ? null : family.optJSONArray("trend");
        int count = days == null ? 0 : days.length();
        int[] values = new int[count];
        String[] labels = new String[count];
        int todayIndex = -1;
        int sum = 0;
        for (int i = 0; i < count; i++) {
            JSONObject day = days.optJSONObject(i);
            values[i] = day == null ? 0 : day.optInt("count");
            labels[i] = day == null ? "" : day.optString("label");
            sum += values[i];
            if (day != null && day.optBoolean("isToday")) todayIndex = i;
        }
        int today = family == null ? 0 : family.optInt("todayCheckins");
        card.addView(headRow(ctx, "近 7 天打卡",
                "共 " + sum + " 次 · 今天 " + today + " 次", Ui.vm(0.9f)));

        Chart.TvBars bars = new Chart.TvBars(ctx);
        bars.setData(values, labels, todayIndex);
        card.addView(bars, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(9.8f))));
        return card;
    }

    private static LinearLayout highlightCard(Context ctx, JSONObject family, JSONArray highlights) {
        LinearLayout card = cardBox(ctx, Ui.vm(1.45f), Ui.vm(1.55f), Ui.vm(2.3f));
        int allDone = family == null ? 0 : family.optInt("allDoneChildren");
        card.addView(headRow(ctx, "今日看点",
                allDone > 0 ? allDone + " 位全勤" : "家里的小动静", Ui.vm(0.9f)));

        LinearLayout list = Ui.col(ctx);
        // 只有两条动静时，让它们在空出来的高度里居中，而不是顶在上边留一大块死白
        list.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams listParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        int shown = 0;
        if (highlights != null) {
            for (int i = 0; i < highlights.length() && shown < 3; i++) {
                JSONObject item = highlights.optJSONObject(i);
                if (item == null) continue;
                LinearLayout line = Ui.row(ctx);
                line.setBackground(Ui.box(0xC7FFFCF6, Ui.vm(1.1f), 0xCCF6E3C8, 1f, ctx));
                line.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.6f)),
                        Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.6f)));
                line.addView(Ui.text(ctx,
                        Ui.safeEmoji(ctx, item.optString("emoji"), "✨"), Ui.vm(1.75f), Ui.INK, false));

                LinearLayout copy = Ui.col(ctx);
                copy.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
                TextView title = Ui.strong(ctx, item.optString("title"), Ui.vm(1.16f), 0xFF5D422E);
                title.setSingleLine(true);
                title.setEllipsize(TextUtils.TruncateAt.END);
                copy.addView(title);
                // 时间这类二级信息以前跟标题挤在同一行，标题被右侧挤得只能缩小；
                // 现在并到第二行的说明里，主文案可以放心把字号吃满
                String detail = item.optString("detail");
                String time = item.optString("timeLabel", "").replace("今天", "").trim();
                StringBuilder sub = new StringBuilder();
                if (!detail.isEmpty()) sub.append(detail);
                if (!time.isEmpty()) {
                    if (sub.length() > 0) sub.append(" · ");
                    sub.append(time);
                }
                if (sub.length() > 0) {
                    TextView detailView = Ui.text(ctx, sub.toString(), Ui.vm(0.98f), 0xFF7A6552, false);
                    detailView.setSingleLine(true);
                    detailView.setEllipsize(TextUtils.TruncateAt.END);
                    copy.addView(detailView);
                }
                line.addView(copy, new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                LinearLayout.LayoutParams lineParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                if (shown > 0) lineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.8f)), 0, 0);
                list.addView(line, lineParams);
                shown++;
            }
        }
        if (shown == 0) {
            TextView empty = Ui.text(ctx, "刚刚的打卡、勋章和作品，会在这里滚动播放。",
                    Ui.vm(1.1f), 0xFF7A6552, false);
            empty.setPadding(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
            card.addView(empty);
        } else {
            card.addView(list, listParams);
            card.addView(waitNote(ctx));
        }
        return card;
    }

    /**
     * 今日看点底部那张小纸条：卡片要撑满整列高度，动静不多时下半截会空着，
     * 压一张带嫩芽贴纸的说明牌在底下，空白就成了留白。
     */
    private static LinearLayout waitNote(Context ctx) {
        LinearLayout note = Ui.col(ctx);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        noteParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
        note.setLayoutParams(noteParams);

        // 一条发丝线把「真动静」和「等待中」分开，免得脚注看着像第三条打卡
        View hair = new View(ctx);
        hair.setBackgroundColor(0x2ED9BC96);
        note.addView(hair, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, Ui.dp(ctx, 1))));

        LinearLayout row = Ui.row(ctx);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, Ui.dp(ctx, Ui.vm(0.7f)), 0, Ui.dp(ctx, Ui.vm(0.2f)));
        note.addView(row);

        ImageView sprout = new ImageView(ctx);
        sprout.setImageResource(R.drawable.em_sprout);
        sprout.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int size = Ui.dp(ctx, Ui.vm(2.5f));
        row.addView(sprout, new LinearLayout.LayoutParams(size, size));

        TextView tip = Ui.text(ctx, "孩子打个卡、拿个勋章，就会自己冒到这儿。",
                Ui.vm(0.95f), 0xFF8A7361, false);
        tip.setSingleLine(true);
        tip.setPadding(Ui.dp(ctx, Ui.vm(0.5f)), 0, 0, 0);
        row.addView(tip);
        return note;
    }

    // ================= 孩子卡 =================

    private static final int[] ACCENTS = {Ui.CORAL, Ui.BLUE, Ui.PINK, Ui.GREEN};

    private static View childCard(Context ctx, JSONObject child, boolean solo, int childCount, int index) {
        int accent = parseColor(child.optString("color"), 0);
        if (accent == 0) accent = ACCENTS[index % ACCENTS.length];
        int soft = Ui.alpha(accent, 0.26f);
        float radius = Ui.vm(3.6f);

        int done = child.optInt("done");
        int total = child.optInt("total");
        int percent = child.optInt("percent");
        int streak = child.optInt("streak");
        boolean allDone = total > 0 && done >= total;
        int remain = Math.max(0, total - done);

        // 外壳：白渐变 + 顶部一条 3dp 实色粗边（投屏最显眼的识别特征）。
        // 投屏那层右上角孩子色柔光是 radial 渐变，Android 画不了局部径向，硬做成整幅渐变
        // 会在右侧压出一条竖色带，比不加更脏，所以这里只用顶条 + 头像底色 + 环形色来区分孩子。
        FrameLayout shell = new FrameLayout(ctx);
        shell.setBackground(cardShellBg(ctx, radius));
        shell.setElevation(Ui.dp(ctx, 7));
        Ui.warmShadow(shell);
        clipRound(shell, radius);

        LinearLayout content = Ui.col(ctx);
        float padH = solo ? Ui.vm(2.6f) : Ui.vm(1.6f);
        float padTop = solo ? Ui.vm(2.4f) : Ui.vm(1.6f);
        content.setPadding(Ui.dp(ctx, padH), Ui.dp(ctx, padTop + Ui.vm(0.55f)),
                Ui.dp(ctx, padH), Ui.dp(ctx, solo ? Ui.vm(2.2f) : Ui.vm(1.4f)));
        shell.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        View topBar = new View(ctx);
        int topTone = allDone ? Ui.GREEN : accent;
        GradientDrawable barBg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {topTone, Ui.lighten(topTone, 0.22f)});
        topBar.setBackground(barBg);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(1.05f)));
        barParams.gravity = Gravity.TOP;
        shell.addView(topBar, barParams);

        // ---- 卡头 ----
        LinearLayout head = Ui.row(ctx);
        float avatarSize = solo ? Ui.vm(9f) : Ui.vm(6.2f);
        // 头像换成本地内置的绘本插画（按客户端存的 emoji 对号入座），对不上再回落成 emoji
        View avatar = Ui.avatar(ctx, child.optString("avatar"), avatarSize, accent);
        head.addView(avatar, new LinearLayout.LayoutParams(
                Ui.dp(ctx, avatarSize), Ui.dp(ctx, avatarSize)));

        LinearLayout idBox = Ui.col(ctx);
        idBox.setPadding(Ui.dp(ctx, Ui.vm(0.85f)), 0, 0, 0);
        TextView name = Ui.strong(ctx, child.optString("name"), Ui.vm(solo ? 3.4f : 2.35f), 0xFF3D291B);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        idBox.addView(name);

        LinearLayout tags = Ui.row(ctx);
        tags.setPadding(0, Ui.dp(ctx, Ui.vm(0.3f)), 0, 0);
        String stage = child.optString("stageLabel");
        if (!stage.isEmpty()) {
            TextView stageView = Ui.text(ctx, stage, Ui.vm(1.02f), 0xFF6B5B4D, false);
            stageView.setSingleLine(true);
            stageView.setBackground(Ui.box(0x1A78716C, Ui.vm(0.9f), ctx));
            stageView.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.12f)),
                    Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.12f)));
            tags.addView(stageView);
        }
        if (streak > 0) {
            TextView streakView = Ui.text(ctx, "🔥 连续 " + streak + " 天", Ui.vm(1.05f), 0xFFC2410C, false);
            streakView.setSingleLine(true);
            streakView.setPadding(Ui.dp(ctx, Ui.vm(0.45f)), 0, 0, 0);
            tags.addView(streakView);
        }
        idBox.addView(tags);
        head.addView(idBox, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // 右侧「今日完成 4/18」做成一枚淡色小卡，数字是这一角唯一的重音
        LinearLayout state = Ui.col(ctx);
        state.setGravity(Gravity.CENTER_HORIZONTAL);
        int stateTone = allDone ? Ui.GREEN : accent;
        GradientDrawable stateBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {Ui.alpha(stateTone, 0.14f), Ui.alpha(stateTone, 0.07f)});
        stateBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.5f)));
        stateBg.setStroke(Math.max(2, Ui.dp(ctx, 1.8f)), Ui.alpha(stateTone, 0.42f));
        state.setBackground(stateBg);
        state.setPadding(Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.45f)),
                Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.45f)));
        state.addView(Ui.strong(ctx, allDone ? "今日全勤" : "今日完成", Ui.vm(0.95f), 0xFF7F6750));
        LinearLayout stateValue = Ui.row(ctx);
        stateValue.setGravity(Gravity.BOTTOM);
        TextView doneView = Ui.strong(ctx, String.valueOf(done), Ui.vm(2.15f), stateTone);
        Ui.tabular(doneView);
        stateValue.addView(doneView);
        TextView totalView = Ui.text(ctx, "/" + total, Ui.vm(1.12f), 0xFF7F6750, false);
        totalView.setPadding(0, 0, 0, Ui.dp(ctx, Ui.vm(0.25f)));
        Ui.tabular(totalView);
        stateValue.addView(totalView);
        state.addView(stateValue);
        head.addView(state);
        content.addView(head, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // ---- 学习 / 史诗 两条实况 ----
        // 家长看孩子卡片，除了「打卡几项」，还想知道学习进度和史诗走到第几关，
        // 所以这两块从各自频道里抽一行摘要放到卡头下面
        LinearLayout info = Ui.row(ctx);
        LinearLayout.LayoutParams infoParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        infoParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.85f)), 0, 0);
        content.addView(info, infoParams);

        float pillSize = solo ? Ui.vm(1.15f) : Ui.vm(0.98f);
        info.addView(infoPill(ctx, studyLabelOf(child), 0xFF2563EB, 0xFFE7EFFF, pillSize),
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams epicParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        epicParams.setMargins(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
        info.addView(infoPill(ctx, epicLabelOf(child, childCount >= 3), 0xFFA16207, 0xFFFFF3D6, pillSize),
                epicParams);
        // 两枚 pill 靠左，剩下的空间留白——撑满整行会像两条空条幅
        info.addView(new View(ctx), new LinearLayout.LayoutParams(0, 1, 1f));

        // ---- 主体：左环 + 右任务 ----
        LinearLayout main = Ui.row(ctx);
        main.setGravity(Gravity.TOP);
        LinearLayout.LayoutParams mainParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        mainParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.15f)), 0, 0);
        content.addView(main, mainParams);

        // 两孩及以内：左栏把「本周 / 连续 / 勋章 / 近 7 天」竖着排进去，环形下面不留死白；
        // 三孩时卡片只有 ~190dp 宽，左栏退回「环 + 一行说明」，数值留在页脚 chip 里
        boolean railRich = childCount <= 2;
        float ringBox = solo ? Ui.vm(25f) : (railRich ? Ui.vm(19f) : Ui.vm(17f));
        float ringSize = solo ? Ui.vm(22f) : (railRich ? Ui.vm(17.4f) : Ui.vm(15.4f));
        LinearLayout ringCol = Ui.col(ctx);
        ringCol.setGravity(Gravity.CENTER_HORIZONTAL);
        Chart.Ring ring = new Chart.Ring(ctx);
        ring.setData(percent / 100f, allDone ? Ui.GREEN : accent,
                percent + "%", "完成度");
        ring.setStyle(Ui.vm(solo ? 5.6f : 4.2f), Ui.vm(1.1f), Ui.alpha(accent, 0.13f), 0xFF4A2F1C);
        ringCol.addView(ring, new LinearLayout.LayoutParams(
                Ui.dp(ctx, ringSize), Ui.dp(ctx, ringSize)));
        TextView note = Ui.text(ctx, remain == 0 ? "今天全部完成" : "还剩 " + remain + " 项",
                Ui.vm(1.12f), 0xFF9B8064, false);
        note.setSingleLine(true);
        note.setGravity(Gravity.CENTER);
        note.setPadding(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
        ringCol.addView(note);

        if (railRich) {
            int badgeBalance = child.has("badgeBalance") ? child.optInt("badgeBalance")
                    : (child.optJSONArray("awards") == null ? 0 : child.optJSONArray("awards").length());

            View railLine = new View(ctx);
            railLine.setBackground(Ui.fadeLine(ctx, 0xFFDFC4A4));
            LinearLayout.LayoutParams railLineParams = new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(solo ? 13f : 11f)), Math.max(1, Ui.dp(ctx, 1f)));
            railLineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.95f)), 0, Ui.dp(ctx, Ui.vm(0.95f)));
            ringCol.addView(railLine, railLineParams);

            ringCol.addView(railStat(ctx, "本周", child.optInt("weekCount") + " 次", accent),
                    railStatParams(ctx, 0));
            ringCol.addView(railStat(ctx, "连续", streak + " 天", accent), railStatParams(ctx, 1));
            ringCol.addView(railStat(ctx, "勋章", badgeBalance + " 枚", accent), railStatParams(ctx, 2));

            ringCol.addView(new View(ctx), new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            JSONArray trend = child.optJSONArray("trend");
            if (trend != null && trend.length() >= 3) {
                int n = trend.length();
                int[] values = new int[n];
                int todayIndex = n - 1;
                for (int i = 0; i < n; i++) {
                    JSONObject day = trend.optJSONObject(i);
                    values[i] = day == null ? 0 : day.optInt("count");
                    if (day != null && day.optBoolean("isToday")) todayIndex = i;
                }
                View sparkLine = new View(ctx);
                sparkLine.setBackground(Ui.fadeLine(ctx, 0xFFDFC4A4));
                LinearLayout.LayoutParams sparkLineParams = new LinearLayout.LayoutParams(
                        Ui.dp(ctx, Ui.vm(solo ? 13f : 11f)), Math.max(1, Ui.dp(ctx, 1f)));
                sparkLineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.2f)), 0, Ui.dp(ctx, Ui.vm(1.5f)));
                ringCol.addView(sparkLine, sparkLineParams);

                Chart.Spark spark = new Chart.Spark(ctx);
                spark.setData(values, todayIndex, allDone ? Ui.GREEN : accent);
                LinearLayout.LayoutParams sparkParams = new LinearLayout.LayoutParams(
                        Ui.dp(ctx, Ui.vm(solo ? 15f : 13f)), Ui.dp(ctx, Ui.vm(7.4f)));
                sparkParams.setMargins(0, 0, 0, 0);
                ringCol.addView(spark, sparkParams);

                TextView sparkCap = Ui.text(ctx, "近 7 天打卡", Ui.vm(1.06f), 0xFF77624F, false);
                sparkCap.setSingleLine(true);
                sparkCap.setGravity(Gravity.CENTER);
                sparkCap.setPadding(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
                ringCol.addView(sparkCap);
            }
        }

        main.addView(ringCol, new LinearLayout.LayoutParams(
                Ui.dp(ctx, ringBox), ViewGroup.LayoutParams.MATCH_PARENT));

        // 任务清单
        LinearLayout tasks = Ui.col(ctx);
        LinearLayout.LayoutParams tasksParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
        tasksParams.setMargins(Ui.dp(ctx, Ui.vm(1.2f)), 0, 0, 0);
        main.addView(tasks, tasksParams);

        LinearLayout taskHead = Ui.row(ctx);
        taskHead.setGravity(Gravity.BOTTOM);
        taskHead.addView(Ui.strong(ctx, childCount >= 3 ? "成长清单" : "今天的成长清单",
                        Ui.vm(1.24f), 0xFF5D422E),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        // 三列时卡片只有 ~190dp 宽，标题和计数会挤在一起；右上角已有「今日完成 5/18」，这里就不再重复
        if (childCount < 3) {
            TextView counts = Ui.text(ctx, done + " 项完成 · " + remain + " 项待办",
                    Ui.vm(0.98f), 0xFF7A6552, false);
            counts.setSingleLine(true);
            taskHead.addView(counts);
        }
        LinearLayout.LayoutParams taskHeadParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        taskHeadParams.setMargins(0, 0, 0, Ui.dp(ctx, Ui.vm(0.3f)));
        tasks.addView(taskHead, taskHeadParams);

        JSONArray items = child.optJSONArray("items");
        int itemCount = items == null ? 0 : items.length();
        int maxTasks = solo ? 12 : (childCount >= 3 ? 9 : 10);
        int visible = Math.min(itemCount, maxTasks);

        // 任务行单独装一层：这一层吃满剩余高度，「还有 N 项」留在层外，
        // 否则 weight 分完空间后它会顶到虚线上去
        LinearLayout rowsBox = Ui.col(ctx);
        LinearLayout.LayoutParams rowsParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        tasks.addView(rowsBox, rowsParams);

        if (itemCount == 0) {
            rowsBox.addView(taskRow(ctx, "🌱", "还没有打卡任务", false, accent));
        } else {
            for (int i = 0; i < visible; i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String raw = item.optString("emoji", "").trim();
                LinearLayout row = taskRow(ctx,
                        raw.isEmpty() ? "" : Ui.safeEmoji(ctx, raw, ""),
                        item.optString("name"), item.optBoolean("done"), accent);
                LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
                rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.45f)), 0, 0);
                rowsBox.addView(row, rowParams);
            }
        }
        int hidden = itemCount - visible;
        if (hidden > 0) {
            TextView more = Ui.text(ctx, "还有 " + hidden + " 项任务", Ui.vm(1.05f), 0xFF7A6552, false);
            LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            moreParams.setMargins(Ui.dp(ctx, Ui.vm(0.2f)), Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
            tasks.addView(more, moreParams);
        }

        // ---- 页脚：渐隐细线 + 三枚 chip（两孩及以内这三项已上移到左栏，页脚让位给任务行） ----
        if (!railRich) {
            View dash = new View(ctx);
            dash.setBackground(Ui.fadeLine(ctx, 0xFFEBD6BF));
            LinearLayout.LayoutParams dashParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, Ui.dp(ctx, 1f)));
            dashParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.85f)), 0, 0);
            content.addView(dash, dashParams);

            LinearLayout foot = Ui.row(ctx);
            foot.setPadding(0, Ui.dp(ctx, Ui.vm(0.7f)), 0, 0);
            foot.addView(footChip(ctx, "本周", child.optInt("weekCount"), "次"));
            LinearLayout.LayoutParams c2 = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            c2.setMargins(Ui.dp(ctx, Ui.vm(0.55f)), 0, 0, 0);
            foot.addView(footChip(ctx, "连续", streak, "天"), c2);
            LinearLayout.LayoutParams c3 = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            c3.setMargins(Ui.dp(ctx, Ui.vm(0.55f)), 0, 0, 0);
            int badges = child.has("badgeBalance") ? child.optInt("badgeBalance")
                    : (child.optJSONArray("awards") == null ? 0 : child.optJSONArray("awards").length());
            foot.addView(footChip(ctx, "勋章", badges, "枚"), c3);
            content.addView(foot, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        return shell;
    }

    /** 左栏一枚数据块：一个小圆点 + 说明 + 右侧数字，用来把环形下方的留白填成信息 */
    private static LinearLayout railStat(Context ctx, String label, String value, int accent) {
        LinearLayout row = Ui.row(ctx);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(Ui.box(Ui.alpha(accent, 0.08f), Ui.vm(1.6f),
                Ui.alpha(accent, 0.2f), 1.6f, ctx));
        row.setPadding(Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.62f)),
                Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.62f)));

        View dot = new View(ctx);
        dot.setBackground(Ui.box(accent, 10f, ctx));
        row.addView(dot, new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.85f))));

        TextView labelView = Ui.text(ctx, label, Ui.vm(1.1f), 0xFF77624F, false);
        labelView.setSingleLine(true);
        LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        labelParams.setMargins(Ui.dp(ctx, Ui.vm(0.6f)), 0, 0, 0);
        row.addView(labelView, labelParams);

        TextView valueView = Ui.strong(ctx, value, Ui.vm(1.62f), Ui.mix(accent, Ui.INK, 0.45f));
        valueView.setSingleLine(true);
        Ui.tabular(valueView);
        row.addView(valueView);
        return row;
    }

    private static LinearLayout.LayoutParams railStatParams(Context ctx, int index) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        if (index > 0) params.setMargins(0, Ui.dp(ctx, Ui.vm(0.6f)), 0, 0);
        return params;
    }

    /** 学习实况：作业科目 + 今天完成几项 + 状态（待完成 / 已完成 / 已点评） */
    private static String studyLabelOf(JSONObject child) {
        JSONObject study = child.optJSONObject("study");
        if (study == null) return "📚 学习 · 暂无记录";
        int total = study.optInt("total", 0);
        int done = study.optInt("done", 0);
        String subject = study.optString("subject").trim();
        String status = study.optString("status");
        if (total <= 0) return "📚 学习 · 今天没留作业";
        StringBuilder sb = new StringBuilder("📚 ");
        sb.append(subject.isEmpty() ? "作业" : subject).append(' ')
                .append(done).append('/').append(total);
        if ("reviewed".equals(status)) {
            sb.append(" · 已点评");
        } else if (done >= total) {
            sb.append(" · 已完成");
        } else {
            sb.append(" · 待完成");
        }
        return sb.toString();
    }

    /** 史诗实况：本学段必达关进度 + 当前章节，待确认的关卡单独标出来。
     * 三列布局卡片窄，去掉章节名只留进度，免得被省略号截成半句。 */
    private static String epicLabelOf(JSONObject child, boolean compact) {
        JSONArray epics = child.optJSONArray("epic");
        JSONObject epic = epics == null ? null : epics.optJSONObject(0);
        if (epic == null) return "⚔️ 史诗 · 待启程";
        int done = epic.optInt("done", 0);
        int total = epic.optInt("total", 0);
        String chapter = epic.optString("chapter").trim();
        boolean finished = epic.optBoolean("finished") || (total > 0 && done >= total);
        StringBuilder sb = new StringBuilder("⚔️ 史诗");
        if (total > 0) sb.append(' ').append(done).append('/').append(total);
        if (finished) {
            sb.append(" · 已通关");
        } else if (!chapter.isEmpty() && !compact) {
            sb.append(" · ").append(chapter);
        }
        int pending = epic.optInt("pending", 0);
        if (pending > 0) sb.append(" · ").append(pending).append(" 关待确认");
        return sb.toString();
    }

    private static LinearLayout infoPill(Context ctx, String text, int fg, int bg, float size) {
        LinearLayout pill = Ui.row(ctx);
        pill.setBackground(Ui.box(bg, Ui.vm(1f), ctx));
        pill.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.35f)),
                Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.35f)));
        TextView view = Ui.text(ctx, text, size, fg, false);
        view.setSingleLine(true);
        view.setEllipsize(TextUtils.TruncateAt.END);
        pill.addView(view, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return pill;
    }

    private static LinearLayout taskRow(Context ctx, String emoji, String name, boolean done, int accent) {
        LinearLayout row = Ui.row(ctx);
        row.setBackground(Ui.box(done ? 0xFFE8FBEE : 0xFFFFFFFF, Ui.vm(1.8f),
                done ? Ui.alpha(Ui.GREEN, 0.55f) : Ui.INK_LINE, 2f, ctx));
        row.setPadding(Ui.dp(ctx, Ui.vm(0.75f)), 0, Ui.dp(ctx, Ui.vm(0.6f)), 0);
        row.setMinimumHeight(Ui.dp(ctx, Ui.vm(4.1f)));

        if (!emoji.isEmpty()) {
            TextView icon = Ui.text(ctx, emoji, Ui.vm(1.9f), Ui.INK, false);
            icon.setGravity(Gravity.CENTER);
            row.addView(icon, new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(3.6f)), ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        TextView label = Ui.text(ctx, name, Ui.vm(1.68f), done ? 0xFF6B7C67 : 0xFF4C3626, false);
        label.setTypeface(Ui.roundedPlain(ctx));
        label.setSingleLine(true);
        label.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        labelParams.setMargins(Ui.dp(ctx, Ui.vm(0.4f)), 0, 0, 0);
        row.addView(label, labelParams);

        TextView check = Ui.text(ctx, done ? "✓" : "", Ui.vm(1.05f),
                done ? 0xFF15803D : 0xFFB6A18D, true);
        check.setGravity(Gravity.CENTER);
        GradientDrawable checkBg = new GradientDrawable();
        checkBg.setShape(GradientDrawable.OVAL);
        checkBg.setColor(done ? 0xFFDCFCE7 : 0x00FFFFFF);
        checkBg.setStroke(Math.max(2, Ui.dp(ctx, 1.8f)), done ? 0xFF4ADE80 : Ui.INK_LINE_STRONG);
        check.setBackground(checkBg);
        row.addView(check, new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(2.05f)), Ui.dp(ctx, Ui.vm(2.05f))));
        return row;
    }

    private static LinearLayout footChip(Context ctx, String label, int value, String unit) {
        LinearLayout chip = Ui.row(ctx);
        chip.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable chipBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xF2FFFDF9, 0xE6FFF6EA});
        chipBg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.2f)));
        chipBg.setStroke(Math.max(2, Ui.dp(ctx, 1.6f)), Ui.INK_LINE);
        chip.setBackground(chipBg);
        chip.setPadding(Ui.dp(ctx, Ui.vm(0.75f)), Ui.dp(ctx, Ui.vm(0.38f)),
                Ui.dp(ctx, Ui.vm(0.75f)), Ui.dp(ctx, Ui.vm(0.38f)));
        chip.addView(Ui.text(ctx, label, Ui.vm(0.95f), 0xFF7A6552, false));
        TextView number = Ui.strong(ctx, String.valueOf(value), Ui.vm(1.28f), 0xFF6B3C1E);
        number.setPadding(Ui.dp(ctx, Ui.vm(0.32f)), 0, Ui.dp(ctx, Ui.vm(0.15f)), 0);
        Ui.tabular(number);
        chip.addView(number);
        chip.addView(Ui.text(ctx, unit, Ui.vm(0.92f), 0xFF7A6552, false));
        return chip;
    }

    // ================= 页脚 =================

    private static LinearLayout quoteBar(Context ctx, String text, String source) {
        LinearLayout bar = Ui.row(ctx);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {0xFFFFFFFF, 0xFFFFF5E6});
        bg.setCornerRadius(Ui.dp(ctx, Ui.vm(2.6f)));
        bg.setStroke(Math.max(2, Ui.dp(ctx, 2.6f)), Ui.INK_LINE);
        bar.setBackground(bg);
        bar.setElevation(Ui.dp(ctx, 2));
        Ui.warmShadow(bar);
        bar.setPadding(Ui.dp(ctx, Ui.vm(1.1f)), 0, Ui.dp(ctx, Ui.vm(1.8f)), 0);

        // 左侧一道短橙条：整条名言有了"引用块"的起点，不再是一片飘着的白
        View rule = new View(ctx);
        GradientDrawable ruleBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFB923C, 0x66FB923C});
        ruleBg.setCornerRadius(Ui.dp(ctx, Ui.vm(0.2f)));
        rule.setBackground(ruleBg);
        LinearLayout.LayoutParams ruleParams = new LinearLayout.LayoutParams(
                Math.max(2, Ui.dp(ctx, Ui.vm(0.3f))), Ui.dp(ctx, Ui.vm(3.2f)));
        ruleParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(1.1f)), 0);
        bar.addView(rule, ruleParams);

        TextView mark = Ui.strong(ctx, "“", Ui.vm(4.2f), 0x3DF97316);
        mark.setPadding(0, 0, Ui.dp(ctx, Ui.vm(0.55f)), 0);
        bar.addView(mark);

        TextView body = Ui.strong(ctx, text, Ui.vm(1.95f), 0xFF5B4230);
        body.setSingleLine(true);
        body.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (source != null && !source.isEmpty()) {
            View gapLine = new View(ctx);
            gapLine.setBackgroundColor(0xFFE9D5BC);
            LinearLayout.LayoutParams gapParams = new LinearLayout.LayoutParams(
                    Math.max(1, Ui.dp(ctx, 1f)), Ui.dp(ctx, Ui.vm(1.5f)));
            gapParams.setMargins(Ui.dp(ctx, Ui.vm(1.2f)), 0, Ui.dp(ctx, Ui.vm(1.2f)), 0);
            bar.addView(gapLine, gapParams);

            TextView from = Ui.text(ctx, source, Ui.vm(1.12f), 0xFF7A6552, false);
            from.setSingleLine(true);
            from.setLetterSpacing(0.02f);
            bar.addView(from);
        }
        return bar;
    }

    private static LinearLayout timerBar(Context ctx, JSONArray timers) {
        LinearLayout bar = Ui.row(ctx);
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[] {0xFF3B2A1D, 0xFF2A1D14});
        bg.setCornerRadius(Ui.dp(ctx, Ui.vm(1.8f)));
        bar.setBackground(bg);
        bar.setPadding(Ui.dp(ctx, Ui.vm(1.2f)), 0, Ui.dp(ctx, Ui.vm(1.2f)), 0);

        int shown = Math.min(3, timers.length());
        for (int i = 0; i < shown; i++) {
            JSONObject timer = timers.optJSONObject(i);
            if (timer == null) continue;
            LinearLayout chip = Ui.row(ctx);
            chip.addView(Ui.text(ctx,
                    Ui.safeEmoji(ctx, timer.optString("emoji"), "⏱"), Ui.vm(1.9f), 0xFFFFEDD5, false));

            LinearLayout copy = Ui.col(ctx);
            copy.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
            copy.addView(Ui.strong(ctx, timer.optString("title"), Ui.vm(1.5f), 0xFFFFF4E8));
            String childName = timer.optString("childName");
            copy.addView(Ui.text(ctx, (childName.isEmpty() ? "" : childName + " · ")
                    + timer.optInt("minutes") + " 分钟", Ui.vm(1.05f), 0xFFC9B29B, false));
            chip.addView(copy);

            TextView remain = Ui.strong(ctx, timer.optString("endsAtLabel", "-"), Ui.vm(1.8f), 0xFFFDBA74);
            remain.setPadding(Ui.dp(ctx, Ui.vm(1f)), 0, 0, 0);
            chip.addView(remain);

            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) chipParams.setMargins(Ui.dp(ctx, Ui.vm(1.4f)), 0, 0, 0);
            bar.addView(chip, chipParams);
        }
        return bar;
    }

    // ================= 小工具 =================

    /** 白卡底：上白到下奶白的渐变 + 一圈深棕描边，卡通贴纸的骨架 */
    private static GradientDrawable cardShellBg(Context ctx, float radius) {
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFFFFFF, 0xFFFFF3DF});
        bg.setCornerRadius(Ui.dp(ctx, radius));
        bg.setStroke(Math.max(2, Ui.dp(ctx, 2.6f)), Ui.INK_LINE);
        return bg;
    }

    /** 投屏 .tb-card：白渐变 + 近白细边 + 暖阴影 */
    private static LinearLayout cardBox(Context ctx, float padV, float padH, float radius) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.boardBg(ctx, radius));
        card.setPadding(Ui.dp(ctx, padH), Ui.dp(ctx, padV), Ui.dp(ctx, padH), Ui.dp(ctx, padV));
        card.setElevation(Ui.dp(ctx, 3));
        Ui.warmShadow(card);
        return card;
    }

    /** 卡头：左边粗标题，右边一枚灰色说明，统一 0.9vmin 的下边距 */
    private static LinearLayout headRow(Context ctx, String title, String right, float bottomVmin) {
        LinearLayout head = Ui.row(ctx);
        head.setGravity(Gravity.BOTTOM);
        head.addView(Ui.strong(ctx, title, Ui.vm(1.26f), 0xFF6B4A33),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            TextView rightView = Ui.text(ctx, right, Ui.vm(1.02f), 0xFF7A6552, false);
            rightView.setSingleLine(true);
            head.addView(rightView);
        }
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(0, 0, 0, Ui.dp(ctx, bottomVmin));
        head.setLayoutParams(params);
        return head;
    }

    /** 圆角裁剪：顶部那条实色粗边要跟着卡片的圆角走，不然会从角上戳出来 */
    private static void clipRound(View view, final float radiusDp) {
        view.setClipToOutline(true);
        view.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View target, Outline outline) {
                outline.setRoundRect(0, 0, target.getWidth(), target.getHeight(),
                        Ui.dp(target.getContext(), radiusDp));
            }
        });
    }

    private static String greeting() {
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (hour < 6) return "夜深了";
        if (hour < 11) return "早上好";
        if (hour < 13) return "中午好";
        if (hour < 18) return "下午好";
        return "晚上好";
    }

    private static int parseColor(String value, int fallback) {
        if (value == null || value.isEmpty()) return fallback;
        try {
            if (value.startsWith("#")) {
                String hex = value.substring(1);
                if (hex.length() == 6) return 0xFF000000 | (int) Long.parseLong(hex, 16);
                if (hex.length() == 8) return (int) Long.parseLong(hex, 16);
            }
        } catch (Exception ignored) {
            // 颜色写错就用默认色，不影响看板
        }
        return fallback;
    }
}
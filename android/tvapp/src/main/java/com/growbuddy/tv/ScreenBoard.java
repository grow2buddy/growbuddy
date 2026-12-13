package com.growbuddy.tv;

import android.content.Context;
import android.graphics.Outline;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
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
        TextView kicker = Ui.strong(ctx, "家庭频道 · 今日现场", Ui.vm(1.12f), 0xFFB45309);
        kicker.setLetterSpacing(0.06f);
        left.addView(kicker);

        String hello = greeting();
        TextView title = Ui.strong(ctx, hello + "，今天也在长大", Ui.vm(3.6f), 0xFF3D291B);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.4f)), 0, 0);
        left.addView(title, titleParams);

        String date = data.optString("dateLabel");
        String weekday = data.optString("weekdayLabel");
        int extra = Math.max(0, data.optInt("totalChildren") - childCount);
        StringBuilder sub = new StringBuilder();
        if (!date.isEmpty()) sub.append(date);
        if (!weekday.isEmpty()) sub.append(sub.length() > 0 ? " · " : "").append(weekday);
        if (extra > 0) sub.append(" · 另有 ").append(extra).append(" 位宝贝");
        if (sub.length() > 0) {
            TextView subView = Ui.text(ctx, sub.toString(), Ui.vm(1.4f), 0xFF9B7C61, false);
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
        glance.addView(glancePill(ctx, String.valueOf(family.optInt("weekCheckins")), "次本周打卡"));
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
        return head;
    }

    private static LinearLayout glancePill(Context ctx, String value, String caption) {
        LinearLayout pill = Ui.row(ctx);
        pill.setBackground(Ui.box(0xB8FFFFFF, Ui.vm(1.4f), 0xE6F3E3D0, 1f, ctx));
        pill.setPadding(Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.7f)),
                Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.7f)));
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.addView(Ui.strong(ctx, value, Ui.vm(1.85f), 0xFFB45309));
        TextView label = Ui.text(ctx, caption, Ui.vm(1.08f), 0xFF967A60, false);
        label.setPadding(Ui.dp(ctx, Ui.vm(0.4f)), Ui.dp(ctx, Ui.vm(0.2f)), 0, 0);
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
            LinearLayout tile = moduleTile(ctx, module, onClick);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
            if (i > 0) params.setMargins(Ui.dp(ctx, Ui.vm(1.1f)), 0, 0, 0);
            strip.addView(tile, params);
        }
        return strip;
    }

    private static LinearLayout moduleTile(Context ctx, final JSONObject module, final OnModuleClick onClick) {
        float radius = Ui.vm(1.9f);
        LinearLayout tile = Ui.col(ctx);
        tile.setPadding(Ui.dp(ctx, Ui.vm(1.3f)), Ui.dp(ctx, Ui.vm(1.15f)),
                Ui.dp(ctx, Ui.vm(1.3f)), Ui.dp(ctx, Ui.vm(1.15f)));
        tile.setElevation(Ui.dp(ctx, 3));

        LinearLayout top = Ui.row(ctx);
        TextView icon = Ui.text(ctx, Ui.safeEmoji(ctx, module.optString("emoji"), "•"),
                Ui.vm(1.35f), Ui.INK, false);
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(Ui.box(0xFFFFF4E8, Ui.vm(0.95f), ctx));
        int iconSize = Ui.dp(ctx, Ui.vm(2.5f));
        top.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));
        TextView title = Ui.text(ctx, module.optString("title"), Ui.vm(1.05f), 0xFF8A6B52, true);
        title.setSingleLine(true);
        title.setPadding(Ui.dp(ctx, Ui.vm(0.6f)), 0, 0, 0);
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        tile.addView(top, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView headline = Ui.strong(ctx, module.optString("headline"), Ui.vm(1.75f), 0xFFB45309);
        headline.setSingleLine(true);
        headline.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams headlineParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        headlineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
        tile.addView(headline, headlineParams);

        String caption = module.optString("caption");
        if (!caption.isEmpty()) {
            TextView note = Ui.text(ctx, caption, Ui.vm(0.95f), 0xFFA18974, false);
            note.setSingleLine(true);
            note.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            noteParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.32f)), 0, 0);
            tile.addView(note, noteParams);
        }

        tile.addView(new View(ctx), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        if (module.has("progress")) {
            int percent = Math.max(0, Math.min(100, module.optInt("progress")));
            LinearLayout bar = (LinearLayout) Ui.progress(ctx, percent / 100f, Ui.CORAL, 2.4f);
            LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, 2.4f));
            barParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
            LinearLayout holder = Ui.row(ctx);
            holder.addView(bar, barParams);
            tile.addView(holder, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        Ui.focusable(tile, Ui.boardBg(ctx, radius),
                Ui.box(0xFFFFFDF9, radius, Ui.alpha(Ui.CORAL, 0.75f), 1.8f, ctx));
        final String key = module.optString("key");
        tile.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                if (onClick != null && !key.isEmpty()) onClick.onModuleClick(key);
            }
        });
        return tile;
    }

    private static View emptyState(Context ctx) {
        LinearLayout box = Ui.col(ctx);
        box.setGravity(Gravity.CENTER);
        TextView emoji = Ui.text(ctx, Ui.safeEmoji(ctx, "🌤️", "☀️"), Ui.vm(8f), Ui.INK, false);
        emoji.setGravity(Gravity.CENTER);
        box.addView(emoji);
        TextView title = Ui.strong(ctx, "还没有孩子档案", Ui.vm(2.4f), 0xFF3D291B);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, Ui.dp(ctx, Ui.vm(1.2f)), 0, 0);
        box.addView(title);
        TextView text = Ui.text(ctx, "在电脑上添加孩子和打卡任务后，这里会自动出现今日看板。",
                Ui.vm(1.4f), 0xFF9B7C61, false);
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, Ui.dp(ctx, Ui.vm(0.6f)), 0, 0);
        box.addView(text);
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
            starBg.setStroke(1, 0xCCFDE68A);
            star.setBackground(starBg);
            star.setPadding(Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.7f)),
                    Ui.dp(ctx, Ui.vm(0.85f)), Ui.dp(ctx, Ui.vm(0.7f)));
            TextView avatar = Ui.text(ctx,
                    Ui.safeEmoji(ctx, family.optString("topChildAvatar"), "🌟"), Ui.vm(2.1f), Ui.INK, false);
            star.addView(avatar);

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
        cell.setBackground(Ui.box(0xA8FFFFFF, Ui.vm(1.1f), 0xE6F7E9D9, 1f, ctx));
        cell.setPadding(Ui.dp(ctx, Ui.vm(0.8f)), Ui.dp(ctx, Ui.vm(0.65f)),
                Ui.dp(ctx, Ui.vm(0.8f)), Ui.dp(ctx, Ui.vm(0.65f)));
        cell.addView(Ui.strong(ctx, String.valueOf(value), Ui.vm(1.75f), 0xFF6B3C1E));
        TextView caption = Ui.text(ctx, label, Ui.vm(0.98f), 0xFFA18974, false);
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
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(9.4f))));
        return card;
    }

    private static LinearLayout highlightCard(Context ctx, JSONObject family, JSONArray highlights) {
        LinearLayout card = cardBox(ctx, Ui.vm(1.45f), Ui.vm(1.55f), Ui.vm(2.3f));
        int allDone = family == null ? 0 : family.optInt("allDoneChildren");
        card.addView(headRow(ctx, "今日看点",
                allDone > 0 ? allDone + " 位全勤" : "家里的小动静", Ui.vm(0.9f)));

        LinearLayout list = Ui.col(ctx);
        list.setGravity(Gravity.TOP);
        list.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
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
                        Ui.safeEmoji(ctx, item.optString("emoji"), "•"), Ui.vm(1.75f), Ui.INK, false));

                LinearLayout copy = Ui.col(ctx);
                copy.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
                TextView title = Ui.strong(ctx, item.optString("title"), Ui.vm(1.16f), 0xFF5D422E);
                title.setSingleLine(true);
                title.setEllipsize(TextUtils.TruncateAt.END);
                copy.addView(title);
                String detail = item.optString("detail");
                if (!detail.isEmpty()) {
                    TextView detailView = Ui.text(ctx, detail, Ui.vm(0.98f), 0xFFA18974, false);
                    detailView.setSingleLine(true);
                    detailView.setEllipsize(TextUtils.TruncateAt.END);
                    copy.addView(detailView);
                }
                line.addView(copy, new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                String time = item.optString("timeLabel", "").replace("今天", "").trim();
                if (!time.isEmpty()) {
                    TextView timeView = Ui.text(ctx, time, Ui.vm(0.95f), 0xFFB09A86, false);
                    timeView.setPadding(Ui.dp(ctx, Ui.vm(0.5f)), 0, 0, 0);
                    line.addView(timeView);
                }
                LinearLayout.LayoutParams lineParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                if (shown > 0) lineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.8f)), 0, 0);
                list.addView(line, lineParams);
                shown++;
            }
        }
        if (shown == 0) {
            TextView empty = Ui.text(ctx, "刚刚的打卡、勋章和作品，会在这里滚动播放。",
                    Ui.vm(1.1f), 0xFFA18974, false);
            empty.setPadding(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
            card.addView(empty);
        } else {
            card.addView(list);
        }
        return card;
    }

    // ================= 孩子卡 =================

    private static final int[] ACCENTS = {Ui.CORAL, Ui.BLUE, Ui.PINK, Ui.GREEN};

    private static View childCard(Context ctx, JSONObject child, boolean solo, int childCount, int index) {
        int accent = parseColor(child.optString("color"), 0);
        if (accent == 0) accent = ACCENTS[index % ACCENTS.length];
        int soft = Ui.alpha(accent, 0.16f);
        float radius = Ui.vm(2.6f);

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
        shell.setBackground(Ui.boardBg(ctx, radius));
        shell.setElevation(Ui.dp(ctx, 3));
        clipRound(shell, radius);

        LinearLayout content = Ui.col(ctx);
        float padH = solo ? Ui.vm(2.6f) : Ui.vm(1.6f);
        float padTop = solo ? Ui.vm(2.4f) : Ui.vm(1.6f);
        content.setPadding(Ui.dp(ctx, padH), Ui.dp(ctx, padTop + Ui.vm(0.55f)),
                Ui.dp(ctx, padH), Ui.dp(ctx, solo ? Ui.vm(2.2f) : Ui.vm(1.4f)));
        shell.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        View topBar = new View(ctx);
        GradientDrawable barBg = new GradientDrawable();
        barBg.setColor(allDone ? Ui.GREEN : accent);
        topBar.setBackground(barBg);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(0.55f)));
        barParams.gravity = Gravity.TOP;
        shell.addView(topBar, barParams);

        // ---- 卡头 ----
        LinearLayout head = Ui.row(ctx);
        float avatarSize = solo ? Ui.vm(9f) : Ui.vm(6.2f);
        TextView avatar = Ui.text(ctx,
                Ui.safeEmoji(ctx, child.optString("avatar"), "🙂"), Ui.vm(solo ? 4.6f : 3.3f), Ui.INK, false);
        avatar.setGravity(Gravity.CENTER);
        avatar.setBackground(Ui.box(soft, Ui.vm(1.9f), ctx));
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
            TextView stageView = Ui.text(ctx, stage, Ui.vm(1.02f), 0xFF78716C, false);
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

        // 右侧「今日完成 4/18」
        LinearLayout state = Ui.col(ctx);
        state.setGravity(Gravity.END);
        state.addView(Ui.strong(ctx, allDone ? "今日全勤" : "今日完成", Ui.vm(1.02f), 0xFFA1836B));
        LinearLayout stateValue = Ui.row(ctx);
        stateValue.setGravity(Gravity.BOTTOM);
        stateValue.addView(Ui.strong(ctx, String.valueOf(done), Ui.vm(2.1f), allDone ? Ui.GREEN : accent));
        TextView totalView = Ui.text(ctx, "/" + total, Ui.vm(1.15f), 0xFFA1836B, false);
        totalView.setPadding(0, 0, 0, Ui.dp(ctx, Ui.vm(0.25f)));
        stateValue.addView(totalView);
        state.addView(stateValue);
        head.addView(state);
        content.addView(head, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // ---- 主体：左环 + 右任务 ----
        LinearLayout main = Ui.row(ctx);
        main.setGravity(Gravity.TOP);
        LinearLayout.LayoutParams mainParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        mainParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.15f)), 0, 0);
        content.addView(main, mainParams);

        float ringBox = solo ? Ui.vm(24f) : Ui.vm(17f);
        float ringSize = solo ? Ui.vm(21f) : Ui.vm(15.4f);
        LinearLayout ringCol = Ui.col(ctx);
        ringCol.setGravity(Gravity.CENTER_HORIZONTAL);
        Chart.Ring ring = new Chart.Ring(ctx);
        ring.setData(percent / 100f, allDone ? Ui.GREEN : accent,
                percent + "%", "完成度");
        ring.setStyle(Ui.vm(solo ? 5f : 3.6f), Ui.vm(1.1f), Ui.alpha(accent, 0.13f), 0xFF4A2F1C);
        ringCol.addView(ring, new LinearLayout.LayoutParams(
                Ui.dp(ctx, ringSize), Ui.dp(ctx, ringSize)));
        TextView note = Ui.text(ctx, remain == 0 ? "今天全部完成" : "还剩 " + remain + " 项",
                Ui.vm(1.02f), 0xFFA18974, false);
        note.setSingleLine(true);
        note.setGravity(Gravity.CENTER);
        note.setPadding(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
        ringCol.addView(note);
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
        taskHead.addView(Ui.strong(ctx, "今天的成长清单", Ui.vm(1.24f), 0xFF5D422E),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView counts = Ui.text(ctx, done + " 项完成 · " + remain + " 项待办",
                Ui.vm(0.98f), 0xFFA18974, false);
        counts.setSingleLine(true);
        taskHead.addView(counts);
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
            TextView more = Ui.text(ctx, "还有 " + hidden + " 项任务", Ui.vm(1.05f), 0xFFA18974, false);
            LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            moreParams.setMargins(Ui.dp(ctx, Ui.vm(0.2f)), Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
            tasks.addView(more, moreParams);
        }

        // ---- 页脚：虚线 + 三枚 chip ----
        View dash = Ui.dashed(ctx, 0xFFF1E1CF);
        LinearLayout.LayoutParams dashParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, 1.5f));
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

        return shell;
    }

    private static LinearLayout taskRow(Context ctx, String emoji, String name, boolean done, int accent) {
        LinearLayout row = Ui.row(ctx);
        row.setBackground(Ui.box(done ? 0xB8F0FDF4 : 0xC7FFFCF6, Ui.vm(1f),
                done ? 0xCCBBF7D0 : 0xD9F6E3C8, 1f, ctx));
        row.setPadding(Ui.dp(ctx, Ui.vm(0.75f)), 0, Ui.dp(ctx, Ui.vm(0.6f)), 0);
        row.setMinimumHeight(Ui.dp(ctx, Ui.vm(4.1f)));

        if (!emoji.isEmpty()) {
            TextView icon = Ui.text(ctx, emoji, Ui.vm(1.9f), Ui.INK, false);
            icon.setGravity(Gravity.CENTER);
            row.addView(icon, new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(3.6f)), ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        TextView label = Ui.text(ctx, name, Ui.vm(1.68f), done ? 0xFF6B7C67 : 0xFF4C3626, false);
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
        checkBg.setStroke(Math.max(1, Ui.dp(ctx, 1)), done ? 0xFF86EFAC : 0xFFE7D8C7);
        check.setBackground(checkBg);
        row.addView(check, new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(1.8f)), Ui.dp(ctx, Ui.vm(1.8f))));
        return row;
    }

    private static LinearLayout footChip(Context ctx, String label, int value, String unit) {
        LinearLayout chip = Ui.row(ctx);
        chip.setBackground(Ui.box(0xE6FFF9F1, Ui.vm(0.9f), 0xE6F6E7D5, 1f, ctx));
        chip.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.4f)),
                Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.4f)));
        chip.addView(Ui.text(ctx, label, Ui.vm(0.98f), 0xFF967A60, false));
        TextView number = Ui.strong(ctx, String.valueOf(value), Ui.vm(1.3f), 0xFF6B3C1E);
        number.setPadding(Ui.dp(ctx, Ui.vm(0.3f)), 0, Ui.dp(ctx, Ui.vm(0.3f)), 0);
        chip.addView(number);
        chip.addView(Ui.text(ctx, unit, Ui.vm(0.98f), 0xFF967A60, false));
        return chip;
    }

    // ================= 页脚 =================

    private static LinearLayout quoteBar(Context ctx, String text, String source) {
        LinearLayout bar = Ui.row(ctx);
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {0xD1FFFFFF, 0x99FFFAF3});
        bg.setCornerRadius(Ui.dp(ctx, Ui.vm(2f)));
        bg.setStroke(1, 0xD9FFFFFF);
        bar.setBackground(bg);
        bar.setPadding(Ui.dp(ctx, Ui.vm(1.8f)), 0, Ui.dp(ctx, Ui.vm(1.8f)), 0);

        TextView mark = Ui.strong(ctx, "“", Ui.vm(4.2f), 0x47F97316);
        mark.setPadding(0, 0, Ui.dp(ctx, Ui.vm(0.6f)), 0);
        bar.addView(mark);

        TextView body = Ui.strong(ctx, text, Ui.vm(1.95f), 0xFF5B4230);
        body.setSingleLine(true);
        body.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (source != null && !source.isEmpty()) {
            TextView from = Ui.text(ctx, "— " + source, Ui.vm(1.15f), 0xFFA18974, false);
            from.setSingleLine(true);
            from.setPadding(Ui.dp(ctx, Ui.vm(0.9f)), 0, 0, 0);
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

    /** 投屏 .tb-card：白渐变 + 近白细边 + 暖阴影 */
    private static LinearLayout cardBox(Context ctx, float padV, float padH, float radius) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.boardBg(ctx, radius));
        card.setPadding(Ui.dp(ctx, padH), Ui.dp(ctx, padV), Ui.dp(ctx, padH), Ui.dp(ctx, padV));
        card.setElevation(Ui.dp(ctx, 3));
        return card;
    }

    /** 卡头：左边粗标题，右边一枚灰色说明，统一 0.9vmin 的下边距 */
    private static LinearLayout headRow(Context ctx, String title, String right, float bottomVmin) {
        LinearLayout head = Ui.row(ctx);
        head.setGravity(Gravity.BOTTOM);
        head.addView(Ui.strong(ctx, title, Ui.vm(1.26f), 0xFF6B4A33),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            TextView rightView = Ui.text(ctx, right, Ui.vm(1.02f), 0xFFA18974, false);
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
package com.growbuddy.tv;

import android.content.Context;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 「成长看板」：照投屏 src/tv/screens/GrowthScreen.tsx 的骨架重排——
 * 页头 → 一排 7 个指标卡 → 左「成长曲线（含双眼视力）」右「勋章墙」→ 底部「成长画像 + 成长瞬间」。
 * 尺寸全部走 Ui.vm()，与 board.css / polish.css 的 vmin 一一对应。
 */
final class ScreenGrowth {

    private ScreenGrowth() {}

    static View build(Context ctx, JSONObject data) {
        LinearLayout root = Ui.col(ctx);
        root.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 页头的图标、标题、孩子胶囊由 MainActivity 统一画，这里不再重复一次大标题
        LinearLayout.LayoutParams statsParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        root.addView(statsRow(ctx, data), statsParams);

        // 中段：左曲线 / 右勋章墙，吃掉剩余高度
        LinearLayout grid = Ui.row(ctx);
        LinearLayout.LayoutParams gridParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        gridParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.5f)), 0, 0);
        root.addView(grid, gridParams);

        grid.addView(curvePanel(ctx, data), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1.32f));
        LinearLayout.LayoutParams awardParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 0.9f);
        awardParams.setMargins(Ui.dp(ctx, Ui.vm(1.5f)), 0, 0, 0);
        grid.addView(awardPanel(ctx, data), awardParams);

        // 底部：画像 + 瞬间，固定 20vmin，不跟中段抢高度
        LinearLayout bottom = Ui.row(ctx);
        LinearLayout.LayoutParams bottomParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(22f)));
        bottomParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.5f)), 0, 0);
        root.addView(bottom, bottomParams);

        bottom.addView(profilePanel(ctx, data), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1.32f));
        LinearLayout.LayoutParams momentParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 0.9f);
        momentParams.setMargins(Ui.dp(ctx, Ui.vm(1.5f)), 0, 0, 0);
        bottom.addView(momentPanel(ctx, data), momentParams);
        return root;
    }

    // ---------------- 7 个指标卡 ----------------

    private static LinearLayout statsRow(Context ctx, JSONObject data) {
        JSONObject stats = data.optJSONObject("stats");
        JSONArray moments = data.optJSONArray("moments");

        LinearLayout row = Ui.row(ctx);
        float gap = Ui.vm(1.2f);
        row.addView(statCard(ctx, "📏", "身高",
                metricValue(stats, "height"), metricUnit(stats, "height", "cm"),
                0xFFFFF8EB, metricHint(stats, "height")), cell(ctx, gap, true));
        row.addView(statCard(ctx, "⚖️", "体重",
                metricValue(stats, "weight"), metricUnit(stats, "weight", "kg"),
                0xFFF2FFF8, metricHint(stats, "weight")), cell(ctx, gap, true));
        row.addView(statCard(ctx, "🏅", "勋章",
                String.valueOf(stats == null ? 0 : stats.optInt("badgeBalance")), "枚",
                0xFFFFF9E9, "当前可兑换"), cell(ctx, gap, true));
        row.addView(statCard(ctx, "🎨", "作品",
                String.valueOf(stats == null ? 0 : stats.optInt("workCount")), "件",
                0xFFFFF5F8, "都收在展厅"), cell(ctx, gap, true));
        row.addView(statCard(ctx, "🌱", "成长瞬间",
                String.valueOf(moments == null ? 0 : moments.length()), "条",
                0xFFF2FFF8, "第一次和小故事"), cell(ctx, gap, true));
        row.addView(statCard(ctx, "🎬", "录屏",
                String.valueOf(stats == null ? 0 : stats.optInt("recordingCount")), "段",
                0xFFFFF8EB, "大屏随时回看"), cell(ctx, gap, true));
        row.addView(statCard(ctx, "🔥", "连续打卡",
                String.valueOf(stats == null ? 0 : stats.optInt("streak")), "天",
                0xFFF2F8FF, "保持自己的节奏"), cell(ctx, gap, false));
        return row;
    }

    private static LinearLayout.LayoutParams cell(Context ctx, float gap, boolean gapRight) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        if (gapRight) lp.setMargins(0, 0, Ui.dp(ctx, gap), 0);
        return lp;
    }

    /** 投屏 .stat-card：浅色底 + 小标题（emoji + 名）+ 大数字 + 一句提示 */
    private static LinearLayout statCard(Context ctx, String emoji, String label,
                                         String value, String unit, int soft, String hint) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.box(soft, Ui.vm(2f), 0xFFF6E7D6, 1f, ctx));
        card.setPadding(Ui.dp(ctx, Ui.vm(1.3f)), Ui.dp(ctx, Ui.vm(1.1f)),
                Ui.dp(ctx, Ui.vm(1.3f)), Ui.dp(ctx, Ui.vm(1f)));

        // emoji 和卡名合成一个 TextView：少一层测量，7 张卡就能省 7 次
        TextView head = Ui.text(ctx, Ui.safeEmoji(ctx, emoji, "•") + " " + label,
                Ui.vm(1.15f), 0xFF8C6A4F, false);
        head.setSingleLine(true);
        head.setEllipsize(TextUtils.TruncateAt.END);
        card.addView(head, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout valueRow = Ui.row(ctx);
        LinearLayout.LayoutParams valueParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        valueParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.55f)), 0, 0);
        card.addView(valueRow, valueParams);
        boolean empty = "--".equals(value);
        TextView valueView = Ui.strong(ctx, value, Ui.vm(empty ? 2.2f : 2.8f),
                empty ? 0xFF9B8775 : 0xFF4A2C1B);
        valueView.setSingleLine(true);
        valueRow.addView(valueView);
        if (!unit.isEmpty() && !empty) {
            TextView unitView = Ui.text(ctx, unit, Ui.vm(1.15f), 0xFF8A6A50, false);
            unitView.setPadding(Ui.dp(ctx, Ui.vm(0.25f)), 0, 0, 0);
            valueRow.addView(unitView);
        }

        TextView hintView = Ui.text(ctx, hint, Ui.vm(1f), 0xFFA9907A, false);
        hintView.setSingleLine(true);
        hintView.setEllipsize(TextUtils.TruncateAt.END);
        hintView.setPadding(0, Ui.dp(ctx, Ui.vm(0.3f)), 0, 0);
        card.addView(hintView);
        return card;
    }

    private static String metricValue(JSONObject stats, String key) {
        if (stats == null) return "--";
        JSONObject item = stats.optJSONObject(key);
        if (item == null || item.isNull("value")) return "--";
        return trim(item.optDouble("value"));
    }

    private static String metricUnit(JSONObject stats, String key, String fallback) {
        if (stats == null) return fallback;
        JSONObject item = stats.optJSONObject(key);
        if (item == null) return fallback;
        String unit = item.optString("unit");
        return unit.isEmpty() ? fallback : unit;
    }

    private static String metricHint(JSONObject stats, String key) {
        JSONObject item = stats == null ? null : stats.optJSONObject(key);
        if (item == null || item.isNull("value")) return "还没有测量记录";
        String date = dayLabel(item.optString("date"));
        return date.isEmpty() ? "最近一次测量" : "最近测量 " + date;
    }

    // ---------------- 成长曲线 ----------------

    private static LinearLayout curvePanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);

        JSONObject chosen = pickMetric(data);
        LinearLayout headRow = Ui.row(ctx);
        LinearLayout copy = Ui.col(ctx);
        copy.addView(Ui.strong(ctx, "成长曲线", Ui.vm(1.55f), Ui.INK));
        JSONObject stats = data.optJSONObject("stats");
        String hint = metricHint(stats, "height");
        TextView sub = Ui.text(ctx, "还没有测量记录".equals(hint) ? "还没有测量记录" : hint,
                Ui.vm(1.05f), 0xFFA18974, false);
        sub.setSingleLine(true);
        copy.addView(sub);
        headRow.addView(copy, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // 身高 / 体重 两枚切换胶囊（当前项实心橙）
        LinearLayout tabs = Ui.row(ctx);
        headRow.addView(tabs);
        addMetricTab(ctx, tabs, chosen, "height", "📏 身高");
        addMetricTab(ctx, tabs, chosen, "weight", "⚖️ 体重");
        card.addView(headRow);

        // 曲线区：有数据画折线，没数据给一条明确说明
        JSONArray points = chosen == null ? null : chosen.optJSONArray("points");
        int size = points == null ? 0 : points.length();
        LinearLayout chartBox = Ui.col(ctx);
        LinearLayout.LayoutParams chartParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        chartParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.2f)), 0, 0);
        card.addView(chartBox, chartParams);

        if (size < 2) {
            // 没数据时不要留一大片空白：铺一块浅底占位框，把这块面积的用途说清楚
            LinearLayout placeholder = Ui.col(ctx);
            placeholder.setGravity(Gravity.CENTER);
            placeholder.setBackground(Ui.box(0xFFFDF7EE, Ui.vm(1.6f), 0xFFEFE0CE, 1f, ctx));
            TextView icon = Ui.text(ctx, "📈", Ui.vm(3.4f), 0xFFDAC8B0, false);
            icon.setGravity(Gravity.CENTER);
            placeholder.addView(icon);
            TextView empty = Ui.text(ctx, "在电脑端「成长」里记两次测量，这里就会画出曲线",
                    Ui.vm(1.15f), 0xFFA18974, false);
            empty.setGravity(Gravity.CENTER);
            empty.setPadding(0, Ui.dp(ctx, Ui.vm(0.6f)), 0, 0);
            placeholder.addView(empty);
            chartBox.addView(placeholder, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        } else {
            float[] values = new float[size];
            for (int i = 0; i < size; i++) {
                JSONObject point = points.optJSONObject(i);
                values[i] = point == null ? 0 : (float) point.optDouble("value", 0);
            }
            Chart.SparkLine line = new Chart.SparkLine(ctx);
            line.setData(values, Ui.CORAL);
            chartBox.addView(line, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            JSONObject first = points.optJSONObject(0);
            JSONObject last = points.optJSONObject(size - 1);
            TextView range = Ui.text(ctx,
                    dayLabel(first == null ? "" : first.optString("date")) + " — "
                            + dayLabel(last == null ? "" : last.optString("date")),
                    Ui.vm(1f), 0xFFB9A48C, false);
            range.setPadding(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
            chartBox.addView(range);
        }

        // 双眼视力：两张淡蓝小卡
        LinearLayout vision = Ui.row(ctx);
        LinearLayout.LayoutParams visionParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        visionParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.2f)), 0, 0);
        card.addView(vision, visionParams);
        vision.addView(visionCard(ctx, "👁️", "左眼视力", stats, "visionLeft",
                metricOf(data, "vision_left")), cell(ctx, Ui.vm(1.2f), true));
        vision.addView(visionCard(ctx, "👀", "右眼视力", stats, "visionRight",
                metricOf(data, "vision_right")), cell(ctx, Ui.vm(1.2f), false));
        return card;
    }

    private static void addMetricTab(Context ctx, LinearLayout tabs, JSONObject chosen,
                                     String id, String label) {
        boolean active = chosen != null && id.equals(chosen.optString("id"));
        TextView tab = Ui.strong(ctx, label, Ui.vm(1.15f), active ? 0xFFFFFFFF : 0xFF8A6A50);
        tab.setBackground(active
                ? Ui.box(Ui.CORAL, Ui.vm(1.3f), ctx)
                : Ui.box(0xFFFFF4E8, Ui.vm(1.3f), 0xFFF0E1D1, 1f, ctx));
        tab.setPadding(Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.55f)),
                Ui.dp(ctx, Ui.vm(1.15f)), Ui.dp(ctx, Ui.vm(0.55f)));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
        tabs.addView(tab, params);
    }

    private static LinearLayout visionCard(Context ctx, String emoji, String label,
                                           JSONObject stats, String key, JSONObject metric) {
        LinearLayout card = Ui.row(ctx);
        card.setBackground(Ui.box(0xFFEDF4FF, Ui.vm(1.4f), 0xFFD8E6FA, 1f, ctx));
        card.setPadding(Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.9f)),
                Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.9f)));

        TextView icon = Ui.text(ctx, emoji, Ui.vm(2.2f), 0xFF2563EB, false);
        icon.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams iconParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        iconParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.8f)), 0);
        card.addView(icon, iconParams);

        LinearLayout body = Ui.col(ctx);
        body.addView(Ui.text(ctx, label, Ui.vm(1.05f), 0xFF5B7CA6, false));
        String value = "--";
        if (stats != null) {
            JSONObject item = stats.optJSONObject(key);
            if (item != null && !item.isNull("value")) value = trim(item.optDouble("value")) + "度";
        }
        body.addView(Ui.strong(ctx, value, Ui.vm(1.85f), 0xFF1F3F66));
        body.addView(Ui.text(ctx, trendOf(metric), Ui.vm(0.98f), 0xFF7E97B8, false));
        card.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return card;
    }

    private static JSONObject metricOf(JSONObject data, String id) {
        JSONArray metrics = data.optJSONArray("metrics");
        if (metrics == null) return null;
        for (int i = 0; i < metrics.length(); i++) {
            JSONObject metric = metrics.optJSONObject(i);
            if (metric != null && id.equals(metric.optString("id"))) return metric;
        }
        return null;
    }

    private static JSONObject pickMetric(JSONObject data) {
        JSONObject height = metricOf(data, "height");
        if (height != null && pointsOf(height) > 0) return height;
        JSONObject weight = metricOf(data, "weight");
        if (weight != null && pointsOf(weight) > 0) return weight;
        JSONArray metrics = data.optJSONArray("metrics");
        if (metrics != null) {
            for (int i = 0; i < metrics.length(); i++) {
                JSONObject metric = metrics.optJSONObject(i);
                if (metric != null && pointsOf(metric) > 0) return metric;
            }
        }
        return height != null ? height : weight;
    }

    private static int pointsOf(JSONObject metric) {
        JSONArray points = metric == null ? null : metric.optJSONArray("points");
        return points == null ? 0 : points.length();
    }

    /** 投屏 trendOf：两点差值，没有两点就写「最近一次检查」 */
    private static String trendOf(JSONObject metric) {
        if (metric == null) return "最近一次检查";
        JSONArray points = metric.optJSONArray("points");
        if (points == null || points.length() < 2) return "最近一次检查";
        JSONObject last = points.optJSONObject(points.length() - 1);
        JSONObject prev = points.optJSONObject(points.length() - 2);
        if (last == null || prev == null) return "最近一次检查";
        double diff = last.optDouble("value", 0) - prev.optDouble("value", 0);
        if (!Double.isFinite(diff) || Math.abs(diff) < 0.01) return "与上次持平";
        String unit = metric.optString("unit");
        return "较上次 " + (diff > 0 ? "↑" : "↓") + trim(Math.abs(diff)) + unit;
    }

    // ---------------- 勋章墙 ----------------

    private static LinearLayout awardPanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        JSONArray awards = data.optJSONArray("awards");
        int total = awards == null ? 0 : awards.length();
        card.addView(panelHead(ctx, "勋章墙", "每一次坚持都值得被看见",
                total == 0 ? "" : "共 " + total + " 枚"));

        LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        bodyParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);

        if (total == 0) {
            LinearLayout empty = Ui.col(ctx);
            empty.setGravity(Gravity.CENTER);
            TextView emoji = Ui.text(ctx, "🏅", Ui.vm(5f), 0xFFD8C6AE, false);
            emoji.setGravity(Gravity.CENTER);
            empty.addView(emoji);
            TextView text = Ui.text(ctx, "完成打卡和史诗关卡，勋章会挂到这里。",
                    Ui.vm(1.15f), 0xFFA18974, false);
            text.setGravity(Gravity.CENTER);
            text.setPadding(0, Ui.dp(ctx, Ui.vm(0.7f)), 0, 0);
            empty.addView(text);
            card.addView(empty, bodyParams);
            return card;
        }

        // 同名勋章按最高等级去重，最多 8 枚（4 列 × 2 行）
        java.util.LinkedHashMap<String, JSONObject> best = new java.util.LinkedHashMap<>();
        for (int i = 0; i < total; i++) {
            JSONObject award = awards.optJSONObject(i);
            if (award == null) continue;
            String name = award.optString("name");
            JSONObject prev = best.get(name);
            if (prev == null || award.optInt("level") > prev.optInt("level")) best.put(name, award);
        }
        java.util.List<JSONObject> list = new java.util.ArrayList<>(best.values());

        LinearLayout grid = Ui.col(ctx);
        card.addView(grid, bodyParams);
        int shown = Math.min(list.size(), 8);
        int rows = (shown + 3) / 4;
        int index = 0;
        for (int r = 0; r < rows; r++) {
            LinearLayout row = Ui.row(ctx);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            if (r > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.8f)), 0, 0);
            for (int c = 0; c < 4; c++, index++) {
                if (index < shown) {
                    JSONObject award = list.get(index);
                    LinearLayout.LayoutParams cellParams = new LinearLayout.LayoutParams(
                            0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                    if (c > 0) cellParams.setMargins(Ui.dp(ctx, Ui.vm(0.8f)), 0, 0, 0);
                    row.addView(awardTile(ctx, award), cellParams);
                } else {
                    LinearLayout.LayoutParams cellParams = new LinearLayout.LayoutParams(
                            0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                    if (c > 0) cellParams.setMargins(Ui.dp(ctx, Ui.vm(0.8f)), 0, 0, 0);
                    row.addView(new View(ctx), cellParams);
                }
            }
            grid.addView(row, rowParams);
        }
        return card;
    }

    private static LinearLayout awardTile(Context ctx, JSONObject award) {
        String tier = award.optString("tier");
        int bg;
        int stroke;
        if ("legend".equals(tier) || "rainbow".equals(tier)) {
            bg = 0xFFFFF4FB;
            stroke = 0xFFF8D3E8;
        } else if ("gold".equals(tier)) {
            bg = 0xFFFFF9E5;
            stroke = 0xFFF6E0B4;
        } else if ("silver".equals(tier)) {
            bg = 0xFFFFF6E4;
            stroke = 0xFFF3E0C2;
        } else {
            bg = 0xFFFFF6E4;
            stroke = 0xFFF3E0C2;
        }
        LinearLayout tile = Ui.col(ctx);
        tile.setGravity(Gravity.CENTER);
        tile.setBackground(Ui.box(bg, Ui.vm(1.9f), stroke, 1f, ctx));
        tile.setPadding(Ui.dp(ctx, Ui.vm(0.5f)), Ui.dp(ctx, Ui.vm(0.9f)),
                Ui.dp(ctx, Ui.vm(0.5f)), Ui.dp(ctx, Ui.vm(0.9f)));

        TextView emoji = Ui.text(ctx, Ui.safeEmoji(ctx, award.optString("emoji"), "🏅"),
                Ui.vm(3.1f), Ui.INK, false);
        emoji.setGravity(Gravity.CENTER);
        tile.addView(emoji);
        TextView name = Ui.text(ctx, award.optString("name"), Ui.vm(1.15f), 0xFF6B5747, false);
        name.setGravity(Gravity.CENTER);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        name.setPadding(0, Ui.dp(ctx, Ui.vm(0.45f)), 0, 0);
        tile.addView(name, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        int level = award.optInt("level");
        if (level > 0) {
            TextView levelView = Ui.text(ctx, "Lv." + level, Ui.vm(0.95f), 0xFFB45309, false);
            levelView.setGravity(Gravity.CENTER);
            tile.addView(levelView);
        }
        return tile;
    }

    // ---------------- 成长画像 ----------------

    private static LinearLayout profilePanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        JSONObject profile = data.optJSONObject("profile");

        StringBuilder sub = new StringBuilder();
        if (profile != null) {
            JSONObject stability = profile.optJSONObject("stability");
            if (stability != null) {
                sub.append(levelLabel(stability.optString("level")));
                if (!stability.isNull("score")) {
                    sub.append(" · 稳定性 ").append(stability.optInt("score")).append(" 分");
                }
                sub.append(" · 连续打卡 ").append(stability.optInt("streak")).append(" 天");
            }
        }
        card.addView(panelHead(ctx, "🧭 成长画像", sub.toString(), ""));

        LinearLayout grid = Ui.row(ctx);
        grid.setGravity(Gravity.TOP);
        LinearLayout.LayoutParams gridParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        gridParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.9f)), 0, 0);
        card.addView(grid, gridParams);

        if (profile == null) {
            TextView empty = Ui.text(ctx, "记录几天打卡后，这里会呈现孩子的节奏与偏好。",
                    Ui.vm(1.15f), 0xFFA18974, false);
            grid.addView(empty);
            return card;
        }

        JSONArray weaknesses = profile.optJSONArray("weaknesses");
        JSONArray interests = profile.optJSONArray("interests");
        JSONObject recent = profile.optJSONObject("recent");

        // ① 薄弱项
        LinearLayout weakCol = profileCol(ctx, grid, 1.1f, "🎯 薄弱项", true);
        if (weaknesses == null || weaknesses.length() == 0) {
            weakCol.addView(Ui.text(ctx, "暂未发现明显短板，继续保持。",
                    Ui.vm(1.05f), 0xFFA18974, false));
        } else {
            for (int i = 0; i < weaknesses.length() && i < 2; i++) {
                JSONObject item = weaknesses.optJSONObject(i);
                if (item == null) continue;
                LinearLayout line = Ui.col(ctx);
                LinearLayout.LayoutParams lineParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                if (i > 0) lineParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.65f)), 0, 0);
                weakCol.addView(line, lineParams);
                TextView label = Ui.strong(ctx, item.optString("label"), Ui.vm(1.1f), 0xFF8C4A2F);
                label.setSingleLine(true);
                label.setEllipsize(TextUtils.TruncateAt.END);
                line.addView(label);
                TextView detail = Ui.text(ctx, item.optString("detail"), Ui.vm(1f), 0xFFA18974, false);
                detail.setSingleLine(true);
                detail.setEllipsize(TextUtils.TruncateAt.END);
                line.addView(detail);
            }
        }

        // ② 兴趣偏好
        LinearLayout tagCol = profileCol(ctx, grid, 1f, "⭐ 兴趣偏好", false);
        if (interests == null || interests.length() == 0) {
            tagCol.addView(Ui.text(ctx, "记录打卡与作品后呈现兴趣方向。",
                    Ui.vm(1.05f), 0xFFA18974, false));
        } else {
            // 兴趣方向按每行两项的纯文本排，不逐个做成胶囊：列宽只有 1/3 屏，胶囊会一路挤到换行
            for (int line = 0; line < 3; line++) {
                StringBuilder text = new StringBuilder();
                for (int i = line * 2; i < interests.length() && i < line * 2 + 2; i++) {
                    JSONObject item = interests.optJSONObject(i);
                    if (item == null) continue;
                    if (text.length() > 0) text.append(" · ");
                    text.append(item.optString("emoji")).append(" ").append(item.optString("label"));
                }
                if (text.length() == 0) continue;
                TextView row = Ui.text(ctx, text.toString(), Ui.vm(1.05f), 0xFF6B5747, false);
                row.setSingleLine(true);
                row.setEllipsize(TextUtils.TruncateAt.END);
                LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                if (line > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.45f)), 0, 0);
                tagCol.addView(row, rowParams);
            }
        }

        // ③ 近期变化
        LinearLayout trendCol = profileCol(ctx, grid, 0.95f, "📈 近期变化", false);
        String overall = recent == null ? "flat" : recent.optString("overall", "flat");
        TextView icon = Ui.text(ctx, "up".equals(overall) ? "↑" : ("down".equals(overall) ? "↓" : "→"),
                Ui.vm(2.4f), "up".equals(overall) ? Ui.GREEN : ("down".equals(overall) ? Ui.CORAL : 0xFFA18974),
                false);
        trendCol.addView(icon);
        TextView summary = Ui.text(ctx, recent == null ? "" : recent.optString("summary"),
                Ui.vm(1.05f), 0xFF6B5747, false);
        summary.setLineSpacing(Ui.dp(ctx, Ui.vm(0.2f)), 1f);
        summary.setPadding(0, Ui.dp(ctx, Ui.vm(0.4f)), 0, 0);
        trendCol.addView(summary);
        return card;
    }

    private static LinearLayout profileCol(Context ctx, LinearLayout parent, float weight,
                                           String title, boolean gapRight) {
        LinearLayout col = Ui.col(ctx);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, weight);
        if (gapRight) params.setMargins(0, 0, Ui.dp(ctx, Ui.vm(1.6f)), 0);
        parent.addView(col, params);
        TextView head = Ui.text(ctx, title, Ui.vm(1.1f), 0xFFB4763C, false);
        head.setPadding(0, 0, 0, Ui.dp(ctx, Ui.vm(0.55f)));
        col.addView(head);
        return col;
    }

    private static String levelLabel(String level) {
        if ("stable".equals(level)) return "状态稳定";
        if ("okay".equals(level)) return "节奏尚可";
        if ("shaky".equals(level)) return "需要坚持";
        return "数据积累中";
    }

    // ---------------- 成长瞬间 ----------------

    private static LinearLayout momentPanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        card.addView(panelHead(ctx, "成长瞬间", "电脑上记的小事也会上大屏", ""));

        JSONArray moments = data.optJSONArray("moments");
        int total = moments == null ? 0 : moments.length();
        LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        bodyParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.9f)), 0, 0);

        if (total == 0) {
            LinearLayout empty = Ui.col(ctx);
            empty.setGravity(Gravity.CENTER);
            TextView emoji = Ui.text(ctx, "🌱", Ui.vm(3.4f), 0xFFD8C6AE, false);
            emoji.setGravity(Gravity.CENTER);
            empty.addView(emoji);
            TextView text = Ui.text(ctx, "还没有成长瞬间，去电脑上记一条吧。",
                    Ui.vm(1.1f), 0xFFA18974, false);
            text.setGravity(Gravity.CENTER);
            text.setPadding(0, Ui.dp(ctx, Ui.vm(0.5f)), 0, 0);
            empty.addView(text);
            card.addView(empty, bodyParams);
            return card;
        }

        LinearLayout list = Ui.col(ctx);
        card.addView(list, bodyParams);
        int shown = Math.min(total, 2);
        for (int i = 0; i < shown; i++) {
            JSONObject moment = moments.optJSONObject(i);
            if (moment == null) continue;
            LinearLayout row = Ui.row(ctx);
            row.setBackground(Ui.box(0xFFFFFAF2, Ui.vm(1.4f), 0xFFF3E3D2, 1f, ctx));
            row.setPadding(Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.8f)),
                    Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.8f)));
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            if (i > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.7f)), 0, 0);
            list.addView(row, rowParams);

            TextView emoji = Ui.text(ctx, Ui.safeEmoji(ctx,
                    moment.optString("emoji", kindEmoji(moment.optString("kind"))), "🌱"),
                    Ui.vm(2.6f), Ui.INK, false);
            emoji.setGravity(Gravity.CENTER);
            emoji.setBackground(Ui.box(Ui.GOLD_SOFT, Ui.vm(1.2f), ctx));
            LinearLayout.LayoutParams emojiParams = new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(5.2f)), Ui.dp(ctx, Ui.vm(5.2f)));
            emojiParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.8f)), 0);
            row.addView(emoji, emojiParams);

            LinearLayout body = Ui.col(ctx);
            body.setGravity(Gravity.CENTER_VERTICAL);
            TextView title = Ui.strong(ctx, moment.optString("title"), Ui.vm(1.3f), Ui.INK);
            title.setSingleLine(true);
            title.setEllipsize(TextUtils.TruncateAt.END);
            body.addView(title);
            String note = moment.optString("note");
            if (!note.isEmpty()) {
                TextView noteView = Ui.text(ctx, note, Ui.vm(1f), 0xFFA18974, false);
                noteView.setSingleLine(true);
                noteView.setEllipsize(TextUtils.TruncateAt.END);
                body.addView(noteView);
            }
            TextView date = Ui.text(ctx, dayLabel(moment.optString("date")),
                    Ui.vm(0.95f), 0xFFB9A48C, false);
            date.setPadding(0, Ui.dp(ctx, Ui.vm(0.15f)), 0, 0);
            body.addView(date);
            row.addView(body, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        return card;
    }

    private static String kindEmoji(String kind) {
        if ("first".equals(kind)) return "🌟";
        if ("funny".equals(kind)) return "😄";
        if ("growth".equals(kind)) return "🌱";
        if ("school".equals(kind)) return "🎒";
        if ("travel".equals(kind)) return "🚗";
        if ("family".equals(kind)) return "🏡";
        return "🌱";
    }

    // ---------------- 通用 ----------------

    private static LinearLayout panel(Context ctx) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.boardBg(ctx, Ui.vm(2.6f)));
        card.setPadding(Ui.dp(ctx, Ui.vm(1.8f)), Ui.dp(ctx, Ui.vm(1.6f)),
                Ui.dp(ctx, Ui.vm(1.8f)), Ui.dp(ctx, Ui.vm(1.6f)));
        card.setElevation(Ui.dp(ctx, 3));
        return card;
    }

    private static LinearLayout panelHead(Context ctx, String title, String sub, String right) {
        LinearLayout head = Ui.row(ctx);
        LinearLayout copy = Ui.col(ctx);
        copy.addView(Ui.strong(ctx, title, Ui.vm(1.55f), Ui.INK));
        if (sub != null && !sub.isEmpty()) {
            TextView subView = Ui.text(ctx, sub, Ui.vm(1.05f), 0xFFA18974, false);
            subView.setSingleLine(true);
            subView.setEllipsize(TextUtils.TruncateAt.END);
            copy.addView(subView);
        }
        head.addView(copy, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            head.addView(Ui.text(ctx, right, Ui.vm(1.05f), 0xFFA18974, false));
        }
        return head;
    }

    private static String dayLabel(String value) {
        if (value == null || value.isEmpty()) return "";
        String[] parts = value.split("-");
        if (parts.length < 3) return value;
        try {
            return Integer.parseInt(parts[1]) + "月" + Integer.parseInt(parts[2]) + "日";
        } catch (NumberFormatException error) {
            return value;
        }
    }

    private static String trim(double value) {
        if (Math.abs(value - Math.rint(value)) < 0.001) return String.valueOf((long) Math.rint(value));
        return String.valueOf(Math.round(value * 10) / 10.0);
    }
}


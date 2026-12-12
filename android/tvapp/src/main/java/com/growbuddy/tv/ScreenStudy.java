package com.growbuddy.tv;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 「学习」：照投屏 src/tv/screens/StudyScreen.tsx 的骨架重排——
 * 顶部一排 6 个统计卡，下面左边作业清单、右边学科完成情况 + 最近成绩。
 * 尺寸全部走 Ui.vm()，与 styles/study.css 的 vmin 一一对应。
 */
final class ScreenStudy {

    private ScreenStudy() {}

    static View build(Context ctx, JSONObject data) {
        LinearLayout root = Ui.col(ctx);
        root.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(statsRow(ctx, data), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(ctx, Ui.vm(12.5f))));

        LinearLayout grid = Ui.row(ctx);
        LinearLayout.LayoutParams gridParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        gridParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.6f)), 0, 0);
        grid.addView(homeworkPanel(ctx, data), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1.55f));

        LinearLayout side = Ui.col(ctx);
        side.addView(subjectPanel(ctx, data), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams scoreParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        scoreParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.6f)), 0, 0);
        side.addView(scorePanel(ctx, data), scoreParams);

        LinearLayout.LayoutParams sideParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
        sideParams.setMargins(Ui.dp(ctx, Ui.vm(1.6f)), 0, 0, 0);
        grid.addView(side, sideParams);
        root.addView(grid, gridParams);
        return root;
    }

    private static LinearLayout panel(Context ctx) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.boardBg(ctx, Ui.vm(2.3f)));
        card.setPadding(Ui.dp(ctx, Ui.vm(1.45f)), Ui.dp(ctx, Ui.vm(1.5f)),
                Ui.dp(ctx, Ui.vm(1.45f)), Ui.dp(ctx, Ui.vm(1.5f)));
        card.setElevation(Ui.dp(ctx, 3));
        return card;
    }

    private static LinearLayout panelHead(Context ctx, String title, String sub, String right) {
        LinearLayout head = Ui.row(ctx);
        LinearLayout copy = Ui.col(ctx);
        copy.addView(Ui.strong(ctx, title, Ui.vm(1.26f), 0xFF5D422E));
        if (sub != null && !sub.isEmpty()) {
            TextView subView = Ui.text(ctx, sub, Ui.vm(0.95f), 0xFFA18974, false);
            subView.setSingleLine(true);
            copy.addView(subView);
        }
        head.addView(copy, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            head.addView(Ui.text(ctx, right, Ui.vm(1.02f), 0xFFA18974, false));
        }
        return head;
    }

    // ---------------- 顶部 6 个统计卡 ----------------

    private static LinearLayout statsRow(Context ctx, JSONObject data) {
        JSONObject stats = data.optJSONObject("stats");
        int todayTotal = stats == null ? 0 : stats.optInt("todayTotal");
        int todayDone = stats == null ? 0 : stats.optInt("todayDone");
        int weekTotal = stats == null ? 0 : stats.optInt("weekTotal");
        int weekDone = stats == null ? 0 : stats.optInt("weekDone");
        int pending = stats == null ? 0 : stats.optInt("pending");
        int overdue = stats == null ? 0 : stats.optInt("overdue");
        int reviewDue = stats == null ? 0 : stats.optInt("reviewDue");
        double monthRate = stats == null || stats.isNull("monthRate") ? -1 : stats.optDouble("monthRate", -1);
        JSONObject lastScore = stats == null ? null : stats.optJSONObject("lastScore");

        LinearLayout row = Ui.row(ctx);
        float gap = Ui.vm(1.2f);

        // 投屏 6 格各自的浅色底：sun / mint / rose / sky / gold / mint
        row.addView(statCard(ctx, "📅 今日作业",
                todayTotal == 0 ? "—" : String.valueOf(todayDone),
                todayTotal == 0 ? "" : "/" + todayTotal,
                0xFFFFF6E4,
                todayTotal == 0 ? "今天没有布置作业"
                        : (todayDone >= todayTotal ? "今天全部完成" : "还没做完")), params(ctx, gap, true));
        row.addView(statCard(ctx, "🗓️ 本周作业",
                weekTotal == 0 ? "—" : String.valueOf(weekDone),
                weekTotal == 0 ? "" : "/" + weekTotal,
                Ui.GREEN_SOFT,
                weekTotal == 0 ? "这周还没有作业" : "周一算起"), params(ctx, gap, true));
        row.addView(statCard(ctx, "⏳ 待完成",
                String.valueOf(pending), "条",
                Ui.PINK_SOFT,
                overdue > 0 ? "其中 " + overdue + " 条已过截止日" : "都在截止日之前"), params(ctx, gap, true));
        row.addView(statCard(ctx, "🧠 待复习知识点",
                String.valueOf(reviewDue), "个",
                Ui.BLUE_SOFT, "到今天就该复习"), params(ctx, gap, true));
        row.addView(statCard(ctx, "📈 近 30 天完成率",
                monthRate < 0 ? "--" : String.valueOf(Math.round(monthRate)),
                monthRate < 0 ? "" : "%",
                Ui.GOLD_SOFT, "按时完成的比例"), params(ctx, gap, true));
        row.addView(statCard(ctx, "📝 最近成绩",
                lastScore == null ? "--" : trim(lastScore.optDouble("score")),
                lastScore == null ? "" : "/" + trim(lastScore.optDouble("fullScore")),
                Ui.GREEN_SOFT,
                lastScore == null ? "还没有录入成绩"
                        : lastScore.optString("subject") + " · " + dayLabel(lastScore.optString("date"))),
                params(ctx, gap, false));
        return row;
    }

    private static LinearLayout.LayoutParams params(Context ctx, float gap, boolean gapRight) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        if (gapRight) lp.setMargins(0, 0, Ui.dp(ctx, gap), 0);
        return lp;
    }

    /** 投屏 .study-stat：左上角一抹浅色渐变 + 小标题 + 巨大数字 + 一句提示 */
    private static LinearLayout statCard(Context ctx, String label, String value, String unit,
                                         int soft, String hint) {
        LinearLayout card = Ui.col(ctx);
        card.setBackground(Ui.box(soft, Ui.vm(1.4f), 0xFFF0E1D1, 1f, ctx));
        card.setPadding(Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.85f)),
                Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.85f)));

        TextView labelView = Ui.text(ctx, label, Ui.vm(1.1f), 0xFF6B5747, false);
        labelView.setSingleLine(true);
        card.addView(labelView);

        LinearLayout valueRow = Ui.row(ctx);
        LinearLayout.LayoutParams valueParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        card.addView(valueRow, valueParams);
        boolean empty = "—".equals(value) || "--".equals(value);
        TextView valueView = Ui.strong(ctx, value, Ui.vm(empty ? 2.6f : 3.5f),
                empty ? 0xFF9B8775 : Ui.INK);
        valueView.setSingleLine(true);
        valueRow.addView(valueView);
        if (!unit.isEmpty()) {
            TextView unitView = Ui.strong(ctx, unit, Ui.vm(1.6f), 0xFF9B8775);
            unitView.setPadding(Ui.dp(ctx, Ui.vm(0.3f)), 0, 0, 0);
            valueRow.addView(unitView);
        }

        TextView hintView = Ui.text(ctx, hint, Ui.vm(1f), 0xFFA18974, false);
        hintView.setSingleLine(true);
        card.addView(hintView);
        return card;
    }

    // ---------------- 作业清单 ----------------

    private static LinearLayout homeworkPanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        card.addView(panelHead(ctx, "作业清单", "最近 8 条，电脑上记的作业会同步过来",
                "今天 " + dayLabel(data.optString("todayLabel"))));

        JSONArray homework = data.optJSONArray("homework");
        int total = homework == null ? 0 : homework.length();
        if (total == 0) {
            card.addView(emptyState(ctx, "📚", "还没有作业记录，在电脑或手机上记一条就会出现在这里。"),
                    new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            return card;
        }

        LinearLayout list = Ui.col(ctx);
        LinearLayout.LayoutParams listParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        listParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
        card.addView(list, listParams);

        int shown = Math.min(total, 8);
        for (int i = 0; i < shown; i++) {
            JSONObject item = homework.optJSONObject(i);
            if (item == null) continue;
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (i > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
            list.addView(homeworkRow(ctx, item), rowParams);
        }
        if (total > shown) {
            TextView more = Ui.text(ctx, "还有 " + (total - shown) + " 条在电脑端查看",
                    Ui.vm(1.05f), 0xFFA18974, false);
            more.setPadding(0, Ui.dp(ctx, Ui.vm(0.9f)), 0, 0);
            card.addView(more);
        }
        // 列表靠上排，剩余高度留白在底部，不用均分把每行拉高
        return card;
    }

    /** 投屏 .study-homework-row：左侧 0.5vmin 彩色粗边 + emoji + 标题/科目/日期/知识点 + 状态胶囊 */
    private static LinearLayout homeworkRow(Context ctx, JSONObject item) {
        String status = item.optString("status");
        boolean reviewed = "reviewed".equals(status);
        boolean done = !"assigned".equals(status);
        boolean overdue = item.optBoolean("overdue");

        int barColor = reviewed ? Ui.GREEN : (done ? Ui.BLUE : Ui.CORAL);
        int bgColor = reviewed ? 0xFFF8FDF9 : (done ? 0xFFFBFCFF : 0xFFFFF4E8);

        LinearLayout row = barBg(ctx, bgColor, barColor);
        row.setPadding(Ui.dp(ctx, Ui.vm(1.4f)), Ui.dp(ctx, Ui.vm(1.1f)),
                Ui.dp(ctx, Ui.vm(1.4f)), Ui.dp(ctx, Ui.vm(1.1f)));

        TextView emoji = Ui.text(ctx, Ui.safeEmoji(ctx, item.optString("emoji"), "📘"),
                Ui.vm(2.2f), Ui.INK, false);
        emoji.setGravity(Gravity.CENTER);
        row.addView(emoji, new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(4.4f)), ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams emojiParams =
                (LinearLayout.LayoutParams) emoji.getLayoutParams();
        emojiParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.8f)), 0);

        LinearLayout body = Ui.col(ctx);
        LinearLayout headRow = Ui.row(ctx);
        TextView title = Ui.strong(ctx, item.optString("title"), Ui.vm(1.55f), Ui.INK);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        headRow.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        String subject = item.optString("subject");
        if (!subject.isEmpty()) {
            TextView subjectChip = Ui.text(ctx, subject, Ui.vm(1.05f), 0xFF8A6A45, false);
            subjectChip.setBackground(Ui.box(Ui.GOLD_SOFT, Ui.vm(1f), ctx));
            subjectChip.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.2f)),
                    Ui.dp(ctx, Ui.vm(0.7f)), Ui.dp(ctx, Ui.vm(0.2f)));
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            chipParams.setMargins(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
            headRow.addView(subjectChip, chipParams);
        }
        body.addView(headRow);

        LinearLayout metaRow = Ui.row(ctx);
        LinearLayout.LayoutParams metaParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        metaParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.35f)), 0, 0);
        body.addView(metaRow, metaParams);
        String date = dayLabel(item.optString("date"));
        if (!date.isEmpty()) {
            metaRow.addView(Ui.text(ctx, date, Ui.vm(1.0f), 0xFFA18974, false), metaGap(ctx));
        }
        String due = dayLabel(item.optString("dueLabel"));
        if (!due.isEmpty()) {
            metaRow.addView(Ui.text(ctx, "截止 " + due, Ui.vm(1.0f), 0xFF6B5747, false), metaGap(ctx));
        }
        if (overdue) {
            metaRow.addView(Ui.text(ctx, "已超期", Ui.vm(1.0f), 0xFFD9480F, true), metaGap(ctx));
        }
        String grade = item.optString("teacherGradeLabel");
        if (!grade.isEmpty()) {
            metaRow.addView(Ui.text(ctx, "老师评价 " + grade, Ui.vm(1.0f), Ui.GREEN, true), metaGap(ctx));
        }

        JSONArray points = item.optJSONArray("knowledgePoints");
        if (points != null && points.length() > 0) {
            LinearLayout pointRow = Ui.row(ctx);
            LinearLayout.LayoutParams pointParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            pointParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.45f)), 0, 0);
            body.addView(pointRow, pointParams);
            for (int i = 0; i < points.length() && i < 4; i++) {
                String point = points.optString(i, "");
                if (point.isEmpty()) continue;
                TextView chip = Ui.text(ctx, point, Ui.vm(0.95f), 0xFF2B5BB5, false);
                chip.setBackground(Ui.box(Ui.BLUE_SOFT, Ui.vm(1f), ctx));
                chip.setPadding(Ui.dp(ctx, Ui.vm(0.65f)), Ui.dp(ctx, Ui.vm(0.15f)),
                        Ui.dp(ctx, Ui.vm(0.65f)), Ui.dp(ctx, Ui.vm(0.15f)));
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                p.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.5f)), 0);
                pointRow.addView(chip, p);
            }
        }

        row.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        String label = item.optString("statusLabel", done ? "已完成" : "待完成");
        TextView chip = Ui.text(ctx, label, Ui.vm(1.05f),
                reviewed ? 0xFF1F7A3D : (done ? 0xFF2B5BB5 : 0xFFB45309), false);
        chip.setBackground(Ui.box(reviewed ? Ui.GREEN_SOFT : (done ? Ui.BLUE_SOFT : Ui.CORAL_SOFT),
                Ui.vm(1.2f), ctx));
        chip.setPadding(Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.35f)),
                Ui.dp(ctx, Ui.vm(0.9f)), Ui.dp(ctx, Ui.vm(0.35f)));
        LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        chipParams.setMargins(Ui.dp(ctx, Ui.vm(0.8f)), 0, 0, 0);
        row.addView(chip, chipParams);
        return row;
    }

    private static LinearLayout.LayoutParams metaGap(Context ctx) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, Ui.dp(ctx, Ui.vm(1f)), 0);
        return lp;
    }

    /** 行底：浅色填充 + 左侧一根粗色条（GradientDrawable 画不了单边，叠一层自绘） */
    private static LinearLayout barBg(Context ctx, int fill, final int barColor) {
        final float barWidthVmin = 0.5f;
        final float radiusDp = Ui.vm(1.4f);
        LinearLayout row = new LinearLayout(ctx) {
            private final android.graphics.Paint paint =
                    new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(android.graphics.Canvas canvas) {
                super.onDraw(canvas);
                paint.setColor(barColor);
                float w = Ui.dp(getContext(), barWidthVmin * 5.4f);
                float r = Ui.dp(getContext(), radiusDp);
                canvas.drawRoundRect(0, 0, w, getHeight(), r, r, paint);
            }
        };
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(Ui.box(fill, radiusDp, 0xFFF0E1D1, 1f, ctx));
        return row;
    }

    // ---------------- 学科完成情况 ----------------

    private static LinearLayout subjectPanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        card.addView(panelHead(ctx, "学科完成情况", "近 30 天各科作业", ""));

        JSONArray subjects = data.optJSONArray("subjects");
        int count = subjects == null ? 0 : subjects.length();
        if (count == 0) {
            LinearLayout empty = Ui.row(ctx);
            LinearLayout.LayoutParams emptyParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            emptyParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.2f)), 0, 0);
            card.addView(empty, emptyParams);
            empty.addView(Ui.text(ctx, "📘", Ui.vm(1.8f), 0xFFA18974, false));
            TextView text = Ui.text(ctx, "近 30 天还没有作业记录", Ui.vm(1.15f), 0xFFA18974, false);
            text.setPadding(Ui.dp(ctx, Ui.vm(0.7f)), 0, 0, 0);
            empty.addView(text);
            return card;
        }

        LinearLayout list = Ui.col(ctx);
        LinearLayout.LayoutParams listParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        listParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.1f)), 0, 0);
        card.addView(list, listParams);

        int limit = Math.min(count, 5);
        for (int i = 0; i < limit; i++) {
            JSONObject subject = subjects.optJSONObject(i);
            if (subject == null) continue;
            int done = subject.optInt("done");
            int total = subject.optInt("total");
            LinearLayout row = Ui.row(ctx);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (i > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(0.9f)), 0, 0);
            list.addView(row, rowParams);

            TextView name = Ui.text(ctx,
                    Ui.safeEmoji(ctx, subject.optString("emoji"), "📘") + " " + subject.optString("subject"),
                    Ui.vm(1.2f), 0xFF6B5747, false);
            name.setSingleLine(true);
            name.setEllipsize(TextUtils.TruncateAt.END);
            row.addView(name, new LinearLayout.LayoutParams(
                    Ui.dp(ctx, Ui.vm(11f)), ViewGroup.LayoutParams.WRAP_CONTENT));

            LinearLayout track = Ui.row(ctx);
            track.setBackground(Ui.box(Ui.LINE, Ui.vm(0.55f), ctx));
            LinearLayout.LayoutParams trackParams = new LinearLayout.LayoutParams(
                    0, Ui.dp(ctx, Ui.vm(1.1f)), 1f);
            trackParams.setMargins(Ui.dp(ctx, Ui.vm(1f)), 0, Ui.dp(ctx, Ui.vm(1f)), 0);
            row.addView(track, trackParams);
            float ratio = total == 0 ? 0f : Math.min(1f, done / (float) total);
            if (ratio > 0) {
                View fill = new View(ctx);
                fill.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                        new int[] {Ui.GOLD, Ui.CORAL}));
                track.addView(fill, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, ratio));
                if (ratio < 0.999f) {
                    track.addView(new View(ctx),
                            new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f - ratio));
                }
            }

            row.addView(Ui.text(ctx, total == 0 ? "—" : done + "/" + total, Ui.vm(1.12f), 0xFF9B8775, false),
                    new LinearLayout.LayoutParams(
                            Ui.dp(ctx, Ui.vm(5.5f)), ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        return card;
    }

    // ---------------- 最近成绩 ----------------

    private static LinearLayout scorePanel(Context ctx, JSONObject data) {
        LinearLayout card = panel(ctx);
        card.addView(panelHead(ctx, "最近成绩", "录入的考试分数", ""));

        JSONArray scores = data.optJSONArray("scores");
        int count = scores == null ? 0 : scores.length();
        JSONObject stats = data.optJSONObject("stats");
        JSONObject lastScore = stats == null ? null : stats.optJSONObject("lastScore");

        if (count == 0 && lastScore == null) {
            card.addView(emptyState(ctx, "📝", "还没有成绩记录，在电脑上录一次考试就有了"),
                    new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            return card;
        }

        LinearLayout list = Ui.col(ctx);
        LinearLayout.LayoutParams listParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        listParams.setMargins(0, Ui.dp(ctx, Ui.vm(1.1f)), 0, 0);
        card.addView(list, listParams);

        if (count > 0) {
            int limit = Math.min(count, 4);
            for (int i = 0; i < limit; i++) {
                JSONObject score = scores.optJSONObject(i);
                if (score == null) continue;
                LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                if (i > 0) rowParams.setMargins(0, Ui.dp(ctx, Ui.vm(1f)), 0, 0);
                list.addView(scoreRow(ctx, score.optString("emoji"), score.optString("examName"),
                        score.optString("subject"), dayLabel(score.optString("date")),
                        trim(score.optDouble("score")), trim(score.optDouble("fullScore")),
                        score.optString("rankLabel")), rowParams);
            }
        } else {
            list.addView(scoreRow(ctx, "📝", "最近一次", lastScore.optString("subject"),
                    dayLabel(lastScore.optString("date")),
                    trim(lastScore.optDouble("score")), trim(lastScore.optDouble("fullScore")), ""),
                    new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        return card;
    }

    private static LinearLayout scoreRow(Context ctx, String emoji, String examName, String subject,
                                         String date, String score, String fullScore, String rank) {
        LinearLayout row = Ui.row(ctx);
        row.setBackground(Ui.box(0xFFFFF4E8, Ui.vm(1.4f), ctx));
        row.setPadding(Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.9f)),
                Ui.dp(ctx, Ui.vm(1.2f)), Ui.dp(ctx, Ui.vm(0.9f)));

        TextView icon = Ui.text(ctx, Ui.safeEmoji(ctx, emoji, "📝"), Ui.vm(1.9f), Ui.INK, false);
        icon.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams iconParams = new LinearLayout.LayoutParams(
                Ui.dp(ctx, Ui.vm(3.6f)), ViewGroup.LayoutParams.WRAP_CONTENT);
        iconParams.setMargins(0, 0, Ui.dp(ctx, Ui.vm(0.8f)), 0);
        row.addView(icon, iconParams);

        LinearLayout body = Ui.col(ctx);
        TextView name = Ui.text(ctx, examName, Ui.vm(1.35f), Ui.INK, false);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        body.addView(name);
        StringBuilder meta = new StringBuilder(subject);
        if (!date.isEmpty()) meta.append(" · ").append(date);
        if (!rank.isEmpty()) meta.append(" · ").append(rank);
        TextView metaView = Ui.text(ctx, meta.toString(), Ui.vm(1.02f), 0xFF9B8775, false);
        metaView.setSingleLine(true);
        metaView.setEllipsize(TextUtils.TruncateAt.END);
        body.addView(metaView);
        row.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        LinearLayout valueRow = Ui.row(ctx);
        valueRow.setGravity(Gravity.BOTTOM);
        valueRow.addView(Ui.strong(ctx, score, Ui.vm(1.9f), Ui.INK));
        valueRow.addView(Ui.strong(ctx, "/" + fullScore, Ui.vm(1.15f), 0xFF9B8775));
        row.addView(valueRow);
        return row;
    }

    // ---------------- 通用 ----------------

    private static LinearLayout emptyState(Context ctx, String emoji, String text) {
        LinearLayout box = Ui.col(ctx);
        box.setGravity(Gravity.CENTER);
        TextView icon = Ui.text(ctx, emoji, Ui.vm(3.6f), 0xFFC9B9A4, false);
        icon.setGravity(Gravity.CENTER);
        box.addView(icon, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView label = Ui.text(ctx, text, Ui.vm(1.2f), 0xFFA18974, false);
        label.setGravity(Gravity.CENTER);
        label.setPadding(Ui.dp(ctx, Ui.vm(2f)), Ui.dp(ctx, Ui.vm(0.8f)),
                Ui.dp(ctx, Ui.vm(2f)), 0);
        box.addView(label, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return box;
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
package com.growbuddy.tv;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 「亲子点亮」：照投屏 src/tv/screens/EpicScreen.tsx 的骨架重排——
 * 页头（标题 + 右侧待点亮计数）、左侧 2 列待点亮卡片、右侧 28.2vmin 的「怎么点亮」引导栏。
 * 尺寸全部走 Ui.vm()，与 board.css 的 .epic-* 一一对应。
 */
final class ScreenEpic {

    interface Host {
        String server();

        String token();

        void reload();

        void toast(String message);
    }

    private ScreenEpic() {}

    static View build(final Activity activity, JSONObject data, final Host host) {
        boolean requirePin = data.optBoolean("requirePin", true);
        JSONArray items = data.optJSONArray("items");
        int total = items == null ? 0 : items.length();

        LinearLayout root = Ui.col(activity);
        root.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 页头（图标、标题、孩子胶囊）由 MainActivity 统一画，这里只排内容，避免两套标题叠在一起
        LinearLayout layout = Ui.row(activity);
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(layout, layoutParams);

        layout.addView(stage(activity, items, total, host), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        LinearLayout.LayoutParams guideParams = new LinearLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(34f)), ViewGroup.LayoutParams.MATCH_PARENT);
        guideParams.setMargins(Ui.dp(activity, Ui.vm(1.8f)), 0, 0, 0);
        layout.addView(guide(activity, requirePin), guideParams);
        return root;
    }


    // ---------------- 左侧待点亮区 ----------------

    private static LinearLayout stage(final Activity activity, JSONArray items, int total,
                                      final Host host) {
        LinearLayout card = Ui.col(activity);
        card.setBackground(Ui.boardBg(activity, Ui.vm(2.6f)));
        card.setPadding(Ui.dp(activity, Ui.vm(2f)), Ui.dp(activity, Ui.vm(1.8f)),
                Ui.dp(activity, Ui.vm(2f)), Ui.dp(activity, Ui.vm(1.8f)));
        card.setElevation(Ui.dp(activity, 3));

        LinearLayout stageHead = Ui.row(activity);
        LinearLayout copy = Ui.col(activity);
        copy.addView(Ui.text(activity, "今晚待点亮", Ui.vm(1.1f), 0xFFB4763C, false));
        copy.addView(Ui.strong(activity,
                total > 0 ? "孩子已经准备好啦" : "安静地等待下一段故事",
                Ui.vm(1.75f), Ui.INK));
        stageHead.addView(copy, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView count = Ui.strong(activity, total + " 个等你点亮",
                Ui.vm(1.15f), total > 0 ? Ui.CORAL : 0xFF7A6552);
        count.setBackground(Ui.box(total > 0 ? 0xFFFFF1E2 : 0xFFFBF3E8, Ui.vm(1.2f),
                0xFFF3D5B0, 1f, activity));
        count.setPadding(Ui.dp(activity, Ui.vm(1.2f)), Ui.dp(activity, Ui.vm(0.4f)),
                Ui.dp(activity, Ui.vm(1.2f)), Ui.dp(activity, Ui.vm(0.4f)));
        stageHead.addView(count);
        card.addView(stageHead);

        LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        bodyParams.setMargins(0, Ui.dp(activity, Ui.vm(1.2f)), 0, 0);

        if (total == 0) {
            card.addView(emptyState(activity), bodyParams);
            return card;
        }

        LinearLayout grid = Ui.col(activity);
        // 两行卡片按内容定高、整体在剩余空间里居中，比把卡片拉到 380px 高、内容只占一小条好得多
        grid.setGravity(Gravity.TOP);
        card.addView(grid, bodyParams);
        int shown = Math.min(total, 8);
        int rows = (shown + 1) / 2;
        int index = 0;
        for (int r = 0; r < rows; r++) {
            LinearLayout row = Ui.row(activity);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(activity, Ui.vm(13.5f)));
            if (r > 0) rowParams.setMargins(0, Ui.dp(activity, Ui.vm(1.3f)), 0, 0);
            for (int c = 0; c < 2 && index < shown; c++, index++) {
                JSONObject item = items.optJSONObject(index);
                if (item == null) continue;
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                if (c > 0) params.setMargins(Ui.dp(activity, Ui.vm(1.3f)), 0, 0, 0);
                row.addView(itemCard(activity, item, host), params);
            }
            // 单数时补一个空位，卡片不会被拉成整行
            if (row.getChildCount() == 1) {
                row.addView(new View(activity), new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
            }
            grid.addView(row, rowParams);
        }
        if (total > shown) {
            TextView more = Ui.text(activity,
                    "还有 " + (total - shown) + " 个关卡，点亮这几个之后会自动补上",
                    Ui.vm(1.05f), 0xFF7A6552, false);
            more.setSingleLine(true);
            more.setEllipsize(TextUtils.TruncateAt.END);
            more.setPadding(0, Ui.dp(activity, Ui.vm(1f)), 0, 0);
            card.addView(more);
        }
        return card;
    }

    private static LinearLayout emptyState(Activity activity) {
        LinearLayout box = Ui.col(activity);
        box.setGravity(Gravity.CENTER);

        // 夜空横幅：一只纸船和一个月亮。等孩子点了「讲给家人听」，这里就会被关卡卡片填满
        ImageView night = new ImageView(activity);
        night.setImageResource(R.drawable.tv_night);
        night.setScaleType(ImageView.ScaleType.FIT_CENTER);
        box.addView(night, new LinearLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(52f)), Ui.dp(activity, Ui.vm(21.5f))));

        TextView title = Ui.strong(activity, "暂时没有等待点亮的关卡", Ui.vm(2.05f), 0xFF5D422E);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleParams.setMargins(0, Ui.dp(activity, Ui.vm(1.2f)), 0, 0);
        box.addView(title, titleParams);

        TextView hint = Ui.text(activity,
                "孩子在电脑上点「讲给家人听」之后，这里会出现关卡，按下 OK 就能点亮。",
                Ui.vm(1.12f), 0xFF7A6552, false);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(Ui.dp(activity, Ui.vm(3f)), Ui.dp(activity, Ui.vm(0.7f)),
                Ui.dp(activity, Ui.vm(3f)), 0);
        box.addView(hint, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView note = Ui.text(activity, "点亮记录会同步到电脑上的成长档案",
                Ui.vm(1.05f), 0xFFB9A48C, false);
        note.setGravity(Gravity.CENTER);
        note.setPadding(0, Ui.dp(activity, Ui.vm(0.5f)), 0, 0);
        box.addView(note);
        return box;
    }

    /** 投屏 .epic-card：8.6vmin 圆角方图标 + 孩子/关卡/日期 + 右侧「OK 点亮」胶囊 */
    private static View itemCard(final Activity activity, final JSONObject item, final Host host) {
        final LinearLayout card = Ui.row(activity);
        card.setBackground(Ui.box(0xFFFFFCF6, Ui.vm(2f), 0xFFF3E3D2, 1f, activity));
        card.setPadding(Ui.dp(activity, Ui.vm(1.6f)), Ui.dp(activity, Ui.vm(1.3f)),
                Ui.dp(activity, Ui.vm(1.6f)), Ui.dp(activity, Ui.vm(1.3f)));

        String stageEmoji = item.optString("stageEmoji");
        if (stageEmoji == null || stageEmoji.trim().isEmpty()) stageEmoji = "📜";
        TextView emoji = Ui.text(activity, Ui.safeEmoji(activity, stageEmoji, "📜"),
                Ui.vm(4.4f), Ui.INK, false);
        emoji.setGravity(Gravity.CENTER);
        emoji.setBackground(Ui.box(Ui.GOLD_SOFT, Ui.vm(2.4f), 0xFFF6E0B4, 1f, activity));
        LinearLayout.LayoutParams emojiParams = new LinearLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(8.6f)), Ui.dp(activity, Ui.vm(8.6f)));
        emojiParams.setMargins(0, 0, Ui.dp(activity, Ui.vm(1.5f)), 0);
        card.addView(emoji, emojiParams);

        LinearLayout body = Ui.col(activity);
        body.setGravity(Gravity.CENTER_VERTICAL);
        String childName = item.optString("childName");
        body.addView(Ui.text(activity, childName + " 想讲给你听",
                Ui.vm(1.3f), childColor(childName), false));
        TextView title = Ui.strong(activity, item.optString("stageTitle"), Ui.vm(2.05f), Ui.INK);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        title.setPadding(0, Ui.dp(activity, Ui.vm(0.35f)), 0, 0);
        body.addView(title);
        String date = item.optString("date");
        TextView dateView = Ui.text(activity,
                (date.isEmpty() ? "" : date + " · ") + "已讲完，等待家人确认",
                Ui.vm(1.2f), 0xFF7A6552, false);
        dateView.setSingleLine(true);
        dateView.setEllipsize(TextUtils.TruncateAt.END);
        dateView.setPadding(0, Ui.dp(activity, Ui.vm(0.4f)), 0, 0);
        body.addView(dateView);
        card.addView(body, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));

        TextView go = Ui.strong(activity, "OK 点亮", Ui.vm(1.35f), 0xFFFFFFFF);
        go.setGravity(Gravity.CENTER);
        go.setBackground(Ui.box(Ui.CORAL, Ui.vm(1.4f), activity));
        go.setPadding(Ui.dp(activity, Ui.vm(1.4f)), Ui.dp(activity, Ui.vm(0.7f)),
                Ui.dp(activity, Ui.vm(1.4f)), Ui.dp(activity, Ui.vm(0.7f)));
        LinearLayout action = Ui.col(activity);
        action.setGravity(Gravity.CENTER);
        action.addView(go);
        LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        actionParams.setMargins(Ui.dp(activity, Ui.vm(1f)), 0, 0, 0);
        card.addView(action, actionParams);

        Ui.focusable(card,
                Ui.box(0xFFFFFCF6, Ui.vm(2f), 0xFFF3E3D2, 1f, activity),
                Ui.box(0xFFFFF3E6, Ui.vm(2f), Ui.CORAL, 2f, activity));
        card.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                confirm(activity, item, host, card);
            }
        });
        return card;
    }

    // ---------------- 右侧引导栏 ----------------

    private static LinearLayout guide(Activity activity, boolean requirePin) {
        LinearLayout card = Ui.col(activity);
        card.setBackground(Ui.boardBg(activity, Ui.vm(2.6f)));
        card.setPadding(Ui.dp(activity, Ui.vm(1.7f)), Ui.dp(activity, Ui.vm(1.8f)),
                Ui.dp(activity, Ui.vm(1.7f)), Ui.dp(activity, Ui.vm(1.8f)));
        card.setElevation(Ui.dp(activity, 3));

        TextView mark = Ui.text(activity, "✨", Ui.vm(3.4f), Ui.GOLD, false);
        card.addView(mark);
        TextView title = Ui.strong(activity, "怎么点亮？", Ui.vm(1.75f), Ui.INK);
        title.setPadding(0, Ui.dp(activity, Ui.vm(0.6f)), 0, 0);
        card.addView(title);

        String[][] steps = {
                {"1", "电脑上完成一关史诗，点「讲给家人听」"},
                {"2", "电视会跳出这一关，全家人一起听"},
                {"3", "家长按遥控器 OK 确认点亮"},
                {"4", "勋章和称号同步回电脑成长档案"}
        };
        for (int i = 0; i < steps.length; i++) {
            LinearLayout row = Ui.row(activity);
            row.setGravity(Gravity.TOP);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowParams.setMargins(0, Ui.dp(activity, Ui.vm(1.05f)), 0, 0);
            card.addView(row, rowParams);

            TextView index = Ui.strong(activity, steps[i][0], Ui.vm(1.1f), 0xFFB45309);
            index.setGravity(Gravity.CENTER);
            index.setBackground(Ui.box(Ui.GOLD_SOFT, Ui.vm(1.1f), activity));
            row.addView(index, new LinearLayout.LayoutParams(
                    Ui.dp(activity, Ui.vm(3f)), Ui.dp(activity, Ui.vm(3f))));

            TextView text = Ui.text(activity, steps[i][1], Ui.vm(1.18f), 0xFF6B5747, false);
            text.setLineSpacing(Ui.dp(activity, Ui.vm(0.2f)), 1f);
            LinearLayout.LayoutParams textParams = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            textParams.setMargins(Ui.dp(activity, Ui.vm(0.9f)), 0, 0, 0);
            row.addView(text, textParams);
        }

        View filler = new View(activity);
        card.addView(filler, new LinearLayout.LayoutParams(1, 0, 1f));

        TextView pin = Ui.text(activity,
                requirePin ? "🔒 点亮需要家长密码" : "✓ 已关闭家长密码",
                Ui.vm(1.15f), requirePin ? 0xFFB45309 : 0xFF1F7A3D, false);
        pin.setBackground(Ui.box(requirePin ? Ui.CORAL_SOFT : Ui.GREEN_SOFT,
                Ui.vm(1.2f), activity));
        pin.setPadding(Ui.dp(activity, Ui.vm(0.9f)), Ui.dp(activity, Ui.vm(0.45f)),
                Ui.dp(activity, Ui.vm(0.9f)), Ui.dp(activity, Ui.vm(0.45f)));
        card.addView(pin, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView note = Ui.text(activity,
                requirePin ? "确认时会弹出 4 位密码键盘，避免孩子自己点亮。"
                        : "可以在电脑的「家庭电视大屏」设置里开启家长密码。",
                Ui.vm(1.05f), 0xFF7A6552, false);
        note.setLineSpacing(Ui.dp(activity, Ui.vm(0.25f)), 1f);
        note.setPadding(0, Ui.dp(activity, Ui.vm(0.7f)), 0, 0);
        card.addView(note);
        return card;
    }

    // ---------------- 点亮交互 ----------------

    private static final int[] CHILD_COLORS = {
            Ui.CORAL, 0xFF2563EB, 0xFF15803D, 0xFF7C3AED, 0xFFB45309
    };

    /** 按名字稳定取色：同一个孩子每张卡、每次刷新都是同一个颜色 */
    private static int childColor(String name) {
        if (name == null || name.isEmpty()) return Ui.CORAL;
        int hash = 0;
        for (int i = 0; i < name.length(); i++) hash = hash * 31 + name.charAt(i);
        return CHILD_COLORS[Math.abs(hash) % CHILD_COLORS.length];
    }

    private static void confirm(final Activity activity, final JSONObject item, final Host host,
                                final View card) {
        final String recordId = item.optString("recordId");
        if (recordId.isEmpty()) return;
        // requirePin 由上一次拉取的结果决定，这里直接问一次：有密码就弹键盘
        if (!PinState.requirePin) {
            send(activity, host, recordId, "", card);
            return;
        }
        showPin(activity, new PinCallback() {
            @Override
            public void onPin(String pin) {
                send(activity, host, recordId, pin, card);
            }
        });
    }

    private static void send(final Activity activity, final Host host, final String recordId,
                             final String pin, final View card) {
        final String server = host.server();
        final String token = host.token();
        if (server == null || server.isEmpty()) return;
        host.toast("正在点亮…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject body = new JSONObject();
                String message = null;
                try {
                    body.put("token", token);
                    body.put("recordId", recordId);
                    body.put("pin", pin);
                    JSONObject result = Api.post(server, "/tv-link/epic/confirm", body);
                    message = result.optBoolean("ok", true) ? "点亮成功 ✨" : result.optString("error", "点亮成功");
                } catch (Exception error) {
                    message = error.getMessage();
                }
                final String finalMessage = message;
                final boolean ok = finalMessage != null && finalMessage.contains("成功");
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        host.toast(finalMessage);
                        if (ok && card != null) {
                            lightUp(activity, card, new Runnable() {
                                @Override
                                public void run() {
                                    host.reload();
                                }
                            });
                        } else {
                            host.reload();
                        }
                    }
                });
            }
        }).start();
    }

    interface PinCallback {
        void onPin(String pin);
    }

    /** 点亮成功的反馈：卡片描一圈金光、轻轻一跳再落回，然后刷新列表 */
    private static void lightUp(final Activity activity, final View card, final Runnable after) {
        card.setTranslationZ(Ui.dp(activity, 14f));
        card.setBackground(Ui.box(0xFFFFFFFF, Ui.vm(2f), Ui.GOLD, 3f, activity));
        card.animate()
                .scaleX(1.04f).scaleY(1.04f)
                .setDuration(180)
                .setInterpolator(new android.view.animation.DecelerateInterpolator())
                .withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        card.animate()
                                .scaleX(1f).scaleY(1f)
                                .setDuration(240)
                                .setInterpolator(new android.view.animation.AccelerateInterpolator())
                                .withEndAction(new Runnable() {
                                    @Override
                                    public void run() {
                                        if (after != null) after.run();
                                    }
                                })
                                .start();
                    }
                })
                .start();
    }

    /** 4 位家长密码：和整屏同一套暖白卡片 + 橙色点缀，圆点槽回显，遥控器方向键都能走到 */
    private static void showPin(final Activity activity, final PinCallback callback) {
        final LinearLayout panel = Ui.col(activity);
        panel.setBackground(Ui.box(0xFFFFFDF9, Ui.vm(2.8f), Ui.LINE, 1f, activity));
        panel.setPadding(Ui.dp(activity, Ui.vm(2.6f)), Ui.dp(activity, Ui.vm(2.2f)),
                Ui.dp(activity, Ui.vm(2.6f)), Ui.dp(activity, Ui.vm(2.2f)));

        TextView badge = Ui.text(activity, "🔒", Ui.vm(2.2f), Ui.CORAL, false);
        badge.setGravity(Gravity.CENTER);
        badge.setBackground(Ui.box(Ui.CORAL_SOFT, Ui.vm(2.2f), 0xFFF6D3B4, 1f, activity));
        LinearLayout.LayoutParams badgeParams = new LinearLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(4.4f)), Ui.dp(activity, Ui.vm(4.4f)));
        badgeParams.gravity = Gravity.CENTER_HORIZONTAL;
        panel.addView(badge, badgeParams);

        TextView title = Ui.strong(activity, "输入家长密码", Ui.vm(2.2f), Ui.INK);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, Ui.dp(activity, Ui.vm(1.1f)), 0, 0);
        panel.addView(title);

        TextView sub = Ui.text(activity, "点亮这一关，要让家长确认一下", Ui.vm(1.3f), Ui.MUTED, false);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, Ui.dp(activity, Ui.vm(0.45f)), 0, 0);
        panel.addView(sub);

        // 四个圆点槽：填上的是实心橙点，空着的是浅米色描边圈
        final View[] slots = new View[4];
        LinearLayout slotRow = Ui.row(activity);
        slotRow.setGravity(Gravity.CENTER);
        for (int i = 0; i < 4; i++) {
            View slot = new View(activity);
            slot.setBackground(Ui.box(0xFFFBF3E8, Ui.vm(2f), 0xFFEBE0D1, 1f, activity));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    Ui.dp(activity, Ui.vm(4f)), Ui.dp(activity, Ui.vm(4f)));
            if (i > 0) params.setMargins(Ui.dp(activity, Ui.vm(1.5f)), 0, 0, 0);
            slotRow.addView(slot, params);
            slots[i] = slot;
        }
        LinearLayout.LayoutParams slotParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slotParams.gravity = Gravity.CENTER_HORIZONTAL;
        slotParams.setMargins(0, Ui.dp(activity, Ui.vm(1.6f)), 0, Ui.dp(activity, Ui.vm(1.8f)));
        panel.addView(slotRow, slotParams);

        final StringBuilder input = new StringBuilder();
        final Runnable paintDots = new Runnable() {
            @Override
            public void run() {
                for (int i = 0; i < slots.length; i++) {
                    boolean filled = i < input.length();
                    slots[i].setBackground(Ui.box(filled ? Ui.CORAL : 0xFFFBF3E8,
                            Ui.vm(2f), filled ? Ui.CORAL : 0xFFEBE0D1, 1f, activity));
                }
            }
        };

        // 用无标题的透明 Dialog 自己铺一层暗底：AlertDialog 自带的白/黑底和 inset
        // 会在圆角外面露出一圈硬边，和整屏的暖白风格冲突
        final Dialog dialog = new Dialog(activity, android.R.style.Theme_Translucent_NoTitleBar);
        final FrameLayout host = new FrameLayout(activity);
        host.setBackgroundColor(0x73000000);
        panel.setClickable(true);
        FrameLayout.LayoutParams panelParams = new FrameLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(58f)), ViewGroup.LayoutParams.WRAP_CONTENT);
        panelParams.gravity = Gravity.CENTER;
        host.addView(panel, panelParams);
        host.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                dialog.dismiss();
            }
        });
        dialog.setContentView(host);

        LinearLayout pad = Ui.col(activity);
        final int[][] keys = {
                {1, 2, 3},
                {4, 5, 6},
                {7, 8, 9},
                {-1, 0, -2}
        };
        for (final int[] line : keys) {
            LinearLayout row = Ui.row(activity);
            row.setGravity(Gravity.CENTER);
            for (final int key : line) {
                final boolean action = key < 0;
                final boolean confirm = key == -2;
                String label = key == -1 ? "清空" : (confirm ? "确定" : String.valueOf(key));
                final TextView button = Ui.strong(activity, label,
                        action ? Ui.vm(1.45f) : Ui.vm(2.3f), confirm ? 0xFFFFFFFF : Ui.INK);
                button.setGravity(Gravity.CENTER);
                final float radius = Ui.vm(1.7f);
                final GradientDrawable normal = Ui.box(confirm ? Ui.CORAL : 0xFFFFFEFC, radius,
                        confirm ? Ui.CORAL : Ui.LINE, 1f, activity);
                final GradientDrawable focused = Ui.box(confirm ? 0xFFEA6A0C : Ui.CORAL_SOFT, radius,
                        Ui.CORAL, 2f, activity);
                button.setBackground(normal);
                button.setFocusable(true);
                button.setFocusableInTouchMode(true);
                Ui.noDefaultHighlight(button);
                button.setOnFocusChangeListener(new View.OnFocusChangeListener() {
                    @Override
                    public void onFocusChange(View view, boolean hasFocus) {
                        button.setBackground(hasFocus ? focused : normal);
                        button.setTextColor(hasFocus
                                ? (confirm ? 0xFFFFFFFF : Ui.CORAL)
                                : (confirm ? 0xFFFFFFFF : Ui.INK));
                        button.animate().scaleX(hasFocus ? 1.04f : 1f).scaleY(hasFocus ? 1.04f : 1f)
                                .setDuration(120)
                                .start();
                    }
                });
                button.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View view) {
                        if (key == -1) {
                            input.setLength(0);
                        } else if (confirm) {
                            if (input.length() == 4) {
                                dialog.dismiss();
                                callback.onPin(input.toString());
                            }
                            return;
                        } else if (input.length() < 4) {
                            input.append(key);
                        }
                        paintDots.run();
                    }
                });
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        0, Ui.dp(activity, Ui.vm(7.2f)), 1f);
                params.setMargins(Ui.dp(activity, Ui.vm(0.55f)), Ui.dp(activity, Ui.vm(0.55f)),
                        Ui.dp(activity, Ui.vm(0.55f)), Ui.dp(activity, Ui.vm(0.55f)));
                row.addView(button, params);
            }
            pad.addView(row, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        panel.addView(pad, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView hint = Ui.text(activity, "方向键选数字，OK 确认，返回键取消",
                Ui.vm(1.15f), 0xFFB9A48C, false);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(0, Ui.dp(activity, Ui.vm(1.2f)), 0, 0);
        panel.addView(hint);

        dialog.show();
        android.view.Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawableResource(android.R.color.transparent);
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
        // 默认停在中间那颗「5」，方向键四下就能到任意数字
        View middleRow = pad.getChildAt(1);
        if (middleRow instanceof LinearLayout) {
            View middle = ((LinearLayout) middleRow).getChildAt(1);
            middle.requestFocus();
        }
    }

    /** 电脑端是否要求家长密码，由每次拉取 payload 时同步 */
    static final class PinState {
        static volatile boolean requirePin = true;
    }
}



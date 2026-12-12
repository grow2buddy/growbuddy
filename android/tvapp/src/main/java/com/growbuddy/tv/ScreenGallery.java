package com.growbuddy.tv;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.LruCache;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 「作品展厅」：按投屏 GalleryScreen 的结构重排——
 * 顶部一排「作品照片 / 录屏视频」切换胶囊 + 右侧统计，下面 3 列（不足 3 件按件数）图片墙，
 * 每张卡是缩略图 + 白底标题/日期，按「确定」进全屏看图；录屏走 2 列 16:9 卡片，按「确定」播放。
 */
final class ScreenGallery {

    private static final LruCache<String, Bitmap> CACHE = new LruCache<String, Bitmap>(24 * 1024 * 1024) {
        @Override
        protected int sizeOf(String key, Bitmap value) {
            return value.getByteCount();
        }
    };
    private static final ExecutorService POOL = Executors.newFixedThreadPool(3);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private ScreenGallery() {}

    static View build(final Activity activity, JSONObject data, final String server) {
        JSONArray worksRaw = data.optJSONArray("works");
        JSONArray recRaw = data.optJSONArray("recordings");
        final JSONArray works = worksRaw == null ? new JSONArray() : worksRaw;
        final JSONArray recordings = recRaw == null ? new JSONArray() : recRaw;

        LinearLayout root = Ui.col(activity);
        root.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // ---------- 顶部：左 tab，右统计 ----------
        LinearLayout head = Ui.row(activity);
        final LinearLayout tabsBox = Ui.row(activity);
        head.addView(tabsBox, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        final LinearLayout summaryBox = Ui.row(activity);
        summaryBox.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        head.addView(summaryBox);
        root.addView(head, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        final LinearLayout content = Ui.col(activity);
        LinearLayout.LayoutParams contentParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        contentParams.setMargins(0, Ui.dp(activity, Ui.vm(1.6f)), 0, 0);
        root.addView(content, contentParams);

        final int[] tab = {0};
        final Runnable paint = new Runnable() {
            @Override
            public void run() {
                // tab 胶囊
                tabsBox.removeAllViews();
                String[] labels = {"🖼️ 作品照片", "🎬 录屏视频"};
                for (int i = 0; i < labels.length; i++) {
                    final int index = i;
                    boolean active = tab[0] == index;
                    float radius = Ui.vm(1.5f);
                    GradientDrawable normal = Ui.box(active ? Ui.CORAL_SOFT : 0xFFFFFEFC, radius,
                            active ? Ui.CORAL : Ui.LINE, 1f, activity);
                    LinearLayout chip = Ui.col(activity);
                    chip.setBackground(normal);
                    chip.setPadding(Ui.dp(activity, Ui.vm(1.7f)), Ui.dp(activity, Ui.vm(0.6f)),
                            Ui.dp(activity, Ui.vm(1.7f)), Ui.dp(activity, Ui.vm(0.6f)));
                    chip.addView(Ui.strong(activity, labels[index], Ui.vm(1.2f),
                            active ? Ui.CORAL : 0xFF8F7561));
                    Ui.focusable(chip, normal,
                            Ui.box(0xFFFFF1E2, radius, Ui.CORAL, 2f, activity));
                    chip.setOnClickListener(new View.OnClickListener() {
                        @Override
                        public void onClick(View view) {
                            if (tab[0] == index) return;
                            tab[0] = index;
                            run();
                        }
                    });
                    LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    if (index > 0) chipParams.setMargins(Ui.dp(activity, Ui.vm(0.8f)), 0, 0, 0);
                    tabsBox.addView(chip, chipParams);
                }

                // 右侧统计
                summaryBox.removeAllViews();
                summaryBox.addView(summaryItem(activity, String.valueOf(works.length()), "件作品"));
                summaryBox.addView(summaryItem(activity, String.valueOf(monthWorks(works)), "件本月新增"));
                summaryBox.addView(summaryItem(activity, String.valueOf(recordings.length()), "段录屏"));
                int minutes = totalMinutes(recordings);
                if (recordings.length() > 0) {
                    summaryBox.addView(summaryItem(activity, String.valueOf(minutes), "分钟"));
                }
                if (works.length() > 0 || recordings.length() > 0) {
                    TextView hint = Ui.text(activity,
                            tab[0] == 0 ? "按「OK」看大图" : "按「OK」播放",
                            Ui.vm(1.15f), 0xFFA18974, false);
                    LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    hintParams.setMargins(Ui.dp(activity, Ui.vm(1.4f)), 0, 0, 0);
                    summaryBox.addView(hint, hintParams);
                }

                // 内容区
                content.removeAllViews();
                if (tab[0] == 0) {
                    if (works.length() == 0) {
                        content.addView(empty(activity, "🖼️", "还没有作品照片",
                                "在电脑上给打卡添加照片后，电视就会变成家庭展厅。"),
                                new LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                    } else {
                        content.addView(worksGrid(activity, works, server),
                                new LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                    }
                } else {
                    if (recordings.length() == 0) {
                        content.addView(empty(activity, "🎬", "还没有录屏",
                                "在电脑上录一段孩子的表演，就能在大屏上回看。"),
                                new LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                    } else {
                        content.addView(recGrid(activity, recordings, server),
                                new LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                    }
                }

                // 遥控：tab 按「下」直接进第一张卡，卡片按「上」回 tab，避免焦点在顶部小胶囊里打转
                View firstCard = firstFocusable(content);
                if (firstCard != null && tabsBox.getChildCount() > 0) {
                    int cardId = firstCard.getId();
                    if (cardId == View.NO_ID) {
                        cardId = View.generateViewId();
                        firstCard.setId(cardId);
                    }
                    View firstTab = tabsBox.getChildAt(0);
                    int tabId = firstTab.getId();
                    if (tabId == View.NO_ID) {
                        tabId = View.generateViewId();
                        firstTab.setId(tabId);
                    }
                    for (int i = 0; i < tabsBox.getChildCount(); i++) {
                        tabsBox.getChildAt(i).setNextFocusDownId(cardId);
                    }
                    firstCard.setNextFocusUpId(tabId);
                }
            }
        };
        paint.run();
        return root;
    }

    private static int monthWorks(JSONArray works) {
        String prefix = new SimpleDateFormat("yyyy-MM", Locale.CHINA).format(new Date());
        int count = 0;
        for (int i = 0; i < works.length(); i++) {
            JSONObject work = works.optJSONObject(i);
            if (work != null && work.optString("date").startsWith(prefix)) count++;
        }
        return count;
    }

    private static int totalMinutes(JSONArray recordings) {
        int seconds = 0;
        for (int i = 0; i < recordings.length(); i++) {
            JSONObject item = recordings.optJSONObject(i);
            if (item != null) seconds += item.optInt("durationSec");
        }
        return Math.round(seconds / 60f);
    }

    /** 统计项：橙色的数字 + 旁边的浅色说明，和投屏 .gallery-summary 一致 */
    private static View summaryItem(Activity activity, String value, String label) {
        LinearLayout row = Ui.row(activity);
        row.addView(Ui.strong(activity, value, Ui.vm(1.5f), 0xFFB45309));
        TextView text = Ui.text(activity, label, Ui.vm(1.15f), 0xFF8F7561, false);
        text.setPadding(Ui.dp(activity, Ui.vm(0.4f)), 0, 0, 0);
        row.addView(text);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(0, 0, Ui.dp(activity, Ui.vm(1.1f)), 0);
        row.setLayoutParams(params);
        return row;
    }

    // ---------------- 作品照片墙 ----------------

    private static View worksGrid(final Activity activity, JSONArray works, final String server) {
        int total = works.length();
        int shown = Math.min(total, 6);
        // 只有 1~2 件时把卡片放大铺满一行，右侧不留大片空白（与投屏一致）
        int columns = shown <= 2 ? Math.max(1, shown) : 3;
        int rows = (shown + columns - 1) / columns;

        LinearLayout grid = Ui.col(activity);
        int index = 0;
        for (int r = 0; r < rows; r++) {
            LinearLayout row = Ui.row(activity);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            if (r > 0) rowParams.setMargins(0, Ui.dp(activity, Ui.vm(1.6f)), 0, 0);
            for (int c = 0; c < columns; c++, index++) {
                if (index >= shown) break;
                JSONObject work = works.optJSONObject(index);
                if (work == null) continue;
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                if (c > 0) params.setMargins(Ui.dp(activity, Ui.vm(1.6f)), 0, 0, 0);
                row.addView(workCard(activity, work, server, works, index), params);
            }
            grid.addView(row, rowParams);
        }
        if (total > shown) {
            TextView more = Ui.text(activity,
                    "还有 " + (total - shown) + " 件作品在电脑端展厅",
                    Ui.vm(1.1f), Ui.MUTED, false);
            more.setPadding(0, Ui.dp(activity, Ui.vm(1.2f)), 0, 0);
            grid.addView(more);
        }
        return grid;
    }

    /** 投屏 .work-card：上面缩略图（占满剩余高度）+ 下面白底标题/日期，焦点时出现「OK 查看」 */
    private static View workCard(final Activity activity, final JSONObject work, final String server,
                                 final JSONArray all, final int index) {
        final float radius = Ui.vm(2.4f);
        final GradientDrawable normal = Ui.box(0xFFFFFFFF, radius, 0xFFF0E1D1, 1f, activity);
        final GradientDrawable focused = Ui.box(0xFFFFFFFF, radius, Ui.CORAL, 2f, activity);

        final LinearLayout card = Ui.col(activity);
        card.setBackground(normal);
        card.setClipToOutline(true);
        card.setElevation(Ui.dp(activity, 2));

        final FrameLayout thumb = new FrameLayout(activity);
        thumb.setBackgroundColor(0xFFF5EDE4);

        final ImageView image = new ImageView(activity);
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        thumb.addView(image, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 图片没加载出来时的兜底：大图标 + 作品名，不会留一块空白
        final LinearLayout fallback = Ui.col(activity);
        fallback.setGravity(Gravity.CENTER);
        fallback.setBackground(Ui.gradient(0xFFFFEDD5, 0xFFFFE4E6, 0f, activity));
        TextView fallbackGlyph = Ui.text(activity, "🖼️", Ui.vm(6f), 0xFFB45309, false);
        fallbackGlyph.setGravity(Gravity.CENTER);
        fallback.addView(fallbackGlyph);
        TextView fallbackTitle = Ui.strong(activity, work.optString("title"), Ui.vm(1.55f), 0xFF9A5A32);
        fallbackTitle.setGravity(Gravity.CENTER);
        fallbackTitle.setSingleLine(true);
        fallbackTitle.setEllipsize(TextUtils.TruncateAt.END);
        fallbackTitle.setPadding(Ui.dp(activity, Ui.vm(1.6f)), Ui.dp(activity, Ui.vm(1f)),
                Ui.dp(activity, Ui.vm(1.6f)), 0);
        fallback.addView(fallbackTitle);
        thumb.addView(fallback, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        JSONArray images = work.optJSONArray("images");
        String first = images != null && images.length() > 0 ? images.optString(0) : "";
        load(image, Api.absolute(server, first), new Runnable() {
            @Override
            public void run() {
                fallback.setVisibility(View.GONE);
            }
        });

        // 多图角标（右下）
        if (images != null && images.length() > 1) {
            TextView count = Ui.strong(activity, images.length() + " 张", Ui.vm(1.15f), 0xFFFFFFFF);
            count.setBackground(Ui.box(0xB33A2818, Ui.vm(1.1f), activity));
            count.setPadding(Ui.dp(activity, Ui.vm(0.9f)), Ui.dp(activity, Ui.vm(0.3f)),
                    Ui.dp(activity, Ui.vm(0.9f)), Ui.dp(activity, Ui.vm(0.3f)));
            FrameLayout.LayoutParams countParams = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            countParams.gravity = Gravity.END | Gravity.BOTTOM;
            countParams.setMargins(0, 0, Ui.dp(activity, Ui.vm(1f)), Ui.dp(activity, Ui.vm(1f)));
            thumb.addView(count, countParams);
        }

        // 「OK 查看」胶囊：平时藏起来，焦点上来才出现（和投屏 .work-open 一样）
        final TextView open = Ui.strong(activity, "OK 查看", Ui.vm(1.15f), 0xFFB45309);
        open.setBackground(Ui.box(0xE6FFFFFF, Ui.vm(1.2f), activity));
        open.setPadding(Ui.dp(activity, Ui.vm(1f)), Ui.dp(activity, Ui.vm(0.3f)),
                Ui.dp(activity, Ui.vm(1f)), Ui.dp(activity, Ui.vm(0.3f)));
        open.setVisibility(View.INVISIBLE);
        FrameLayout.LayoutParams openParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        openParams.gravity = Gravity.START | Gravity.BOTTOM;
        openParams.setMargins(Ui.dp(activity, Ui.vm(1.2f)), 0, 0, Ui.dp(activity, Ui.vm(1.2f)));
        thumb.addView(open, openParams);

        card.addView(thumb, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout meta = Ui.col(activity);
        meta.setBackground(Ui.gradientV(0xFFFFFFFF, 0xFFFFFAF3, activity));
        meta.setPadding(Ui.dp(activity, Ui.vm(1.4f)), Ui.dp(activity, Ui.vm(1.1f)),
                Ui.dp(activity, Ui.vm(1.4f)), Ui.dp(activity, Ui.vm(1.2f)));
        TextView title = Ui.strong(activity, work.optString("title"), Ui.vm(1.8f), Ui.INK);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        meta.addView(title);
        String dateText = work.optString("date") + (work.optBoolean("shared") ? " · 已分享" : "");
        TextView date = Ui.text(activity, dateText, Ui.vm(1.35f), Ui.MUTED, false);
        date.setSingleLine(true);
        date.setPadding(0, Ui.dp(activity, Ui.vm(0.4f)), 0, 0);
        meta.addView(date);
        card.addView(meta, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        card.setFocusable(true);
        card.setFocusableInTouchMode(true);
        card.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override
            public void onFocusChange(View view, boolean hasFocus) {
                view.animate().scaleX(hasFocus ? 1.012f : 1f).scaleY(hasFocus ? 1.012f : 1f)
                        .setDuration(150)
                        .setInterpolator(new android.view.animation.DecelerateInterpolator())
                        .start();
                view.setBackground(hasFocus ? focused : normal);
                open.setVisibility(hasFocus ? View.VISIBLE : View.INVISIBLE);
            }
        });
        card.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showLightbox(activity, all, index, server);
            }
        });
        return card;
    }

    // ---------------- 录屏视频 ----------------

    private static View recGrid(final Activity activity, JSONArray recordings, final String server) {
        int total = Math.min(recordings.length(), 4);
        int rows = (total + 1) / 2;
        LinearLayout grid = Ui.col(activity);
        int index = 0;
        for (int r = 0; r < rows; r++) {
            LinearLayout row = Ui.row(activity);
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
            if (r > 0) rowParams.setMargins(0, Ui.dp(activity, Ui.vm(1.8f)), 0, 0);
            for (int c = 0; c < 2 && index < total; c++, index++) {
                JSONObject recording = recordings.optJSONObject(index);
                if (recording == null) continue;
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                if (c > 0) params.setMargins(Ui.dp(activity, Ui.vm(1.8f)), 0, 0, 0);
                row.addView(recCard(activity, recording, index, server), params);
            }
            if (row.getChildCount() == 1) {
                row.addView(new View(activity), new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
            }
            grid.addView(row, rowParams);
        }
        return grid;
    }

    /** 投屏 .rec-card：16:9 缩略图 + 播放圆钮 + 时长，下面编号/标题/日期 + 「OK 播放」 */
    private static View recCard(final Activity activity, final JSONObject recording, int index,
                                final String server) {
        final float radius = Ui.vm(2.4f);
        final GradientDrawable normal = Ui.box(0xFFFFFEFC, radius, 0xFFF0E1D1, 1f, activity);
        final GradientDrawable focused = Ui.box(0xFFFFFFFF, radius, Ui.CORAL, 2f, activity);

        LinearLayout card = Ui.col(activity);
        card.setBackground(normal);
        card.setClipToOutline(true);
        card.setPadding(Ui.dp(activity, Ui.vm(1.2f)), Ui.dp(activity, Ui.vm(1.2f)),
                Ui.dp(activity, Ui.vm(1.2f)), Ui.dp(activity, Ui.vm(1.2f)));

        FrameLayout thumb = new FrameLayout(activity);
        thumb.setBackground(Ui.box(0xFFF5EDE4, Ui.vm(1.8f), activity));
        thumb.setClipToOutline(true);

        final ImageView image = new ImageView(activity);
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        thumb.addView(image, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        String thumbUrl = recording.optString("thumb");
        load(image, Api.absolute(server, thumbUrl), null);

        TextView play = Ui.strong(activity, "▶", Ui.vm(2.4f), Ui.CORAL);
        play.setGravity(Gravity.CENTER);
        play.setBackground(Ui.box(0xE6FFFFFF, Ui.vm(3.2f), activity));
        FrameLayout.LayoutParams playParams = new FrameLayout.LayoutParams(
                Ui.dp(activity, Ui.vm(6.4f)), Ui.dp(activity, Ui.vm(6.4f)));
        playParams.gravity = Gravity.CENTER;
        thumb.addView(play, playParams);

        int seconds = recording.optInt("durationSec");
        TextView duration = Ui.strong(activity,
                (seconds / 60) + ":" + String.format(Locale.CHINA, "%02d", seconds % 60),
                Ui.vm(1.15f), 0xFFFFFFFF);
        duration.setBackground(Ui.box(0xB33A2818, Ui.vm(1.1f), activity));
        duration.setPadding(Ui.dp(activity, Ui.vm(0.8f)), Ui.dp(activity, Ui.vm(0.3f)),
                Ui.dp(activity, Ui.vm(0.8f)), Ui.dp(activity, Ui.vm(0.3f)));
        FrameLayout.LayoutParams durationParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        durationParams.gravity = Gravity.END | Gravity.BOTTOM;
        durationParams.setMargins(0, 0, Ui.dp(activity, Ui.vm(1.2f)), Ui.dp(activity, Ui.vm(1.2f)));
        thumb.addView(duration, durationParams);

        LinearLayout.LayoutParams thumbParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        card.addView(thumb, thumbParams);

        LinearLayout body = Ui.col(activity);
        body.setPadding(Ui.dp(activity, Ui.vm(0.6f)), Ui.dp(activity, Ui.vm(1.1f)),
                Ui.dp(activity, Ui.vm(0.6f)), Ui.dp(activity, Ui.vm(0.2f)));
        body.addView(Ui.strong(activity,
                "家庭录屏 · " + String.format(Locale.CHINA, "%02d", index + 1),
                Ui.vm(1.12f), 0xFFB45309));
        TextView title = Ui.strong(activity, recording.optString("title"), Ui.vm(2f), Ui.INK);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        title.setPadding(0, Ui.dp(activity, Ui.vm(0.45f)), 0, 0);
        body.addView(title);
        TextView date = Ui.text(activity, recording.optString("date"), Ui.vm(1.35f), Ui.MUTED, false);
        date.setPadding(0, Ui.dp(activity, Ui.vm(0.35f)), 0, 0);
        body.addView(date);
        card.addView(body);

        final String video = Api.absolute(server, recording.optString("video"));
        card.setFocusable(true);
        card.setFocusableInTouchMode(true);
        card.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override
            public void onFocusChange(View view, boolean hasFocus) {
                view.setBackground(hasFocus ? focused : normal);
            }
        });
        card.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                playVideo(activity, recording.optString("title"), video);
            }
        });
        return card;
    }

    // ---------------- 空态 ----------------

    private static View firstFocusable(ViewGroup group) {
        for (int i = 0; i < group.getChildCount(); i++) {
            View child = group.getChildAt(i);
            if (child.getVisibility() != View.VISIBLE) continue;
            if (child.isFocusable()) return child;
            if (child instanceof ViewGroup) {
                View found = firstFocusable((ViewGroup) child);
                if (found != null) return found;
            }
        }
        return null;
    }

    private static View empty(Activity activity, String emoji, String title, String text) {
        LinearLayout box = Ui.col(activity);
        box.setGravity(Gravity.CENTER);
        TextView glyph = Ui.text(activity, emoji, Ui.vm(8f), 0xFFC9B9A4, false);
        glyph.setGravity(Gravity.CENTER);
        box.addView(glyph);
        TextView name = Ui.strong(activity, title, Ui.vm(2.2f), 0xFF6B5747);
        name.setGravity(Gravity.CENTER);
        name.setPadding(0, Ui.dp(activity, Ui.vm(1.2f)), 0, 0);
        box.addView(name);
        TextView note = Ui.text(activity, text, Ui.vm(1.3f), 0xFFA18974, false);
        note.setGravity(Gravity.CENTER);
        note.setPadding(Ui.dp(activity, Ui.vm(4f)), Ui.dp(activity, Ui.vm(0.8f)),
                Ui.dp(activity, Ui.vm(4f)), 0);
        box.addView(note);
        return box;
    }

    // ---------------- 图片加载 ----------------

    private static void load(final ImageView target, final String url) {
        load(target, url, null);
    }

    private static void load(final ImageView target, final String url, final Runnable onLoaded) {
        if (url == null || url.isEmpty()) return;
        Bitmap cached = CACHE.get(url);
        if (cached != null) {
            target.setImageBitmap(cached);
            if (onLoaded != null) onLoaded.run();
            return;
        }
        POOL.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    byte[] raw = Api.bytes(url);
                    final Bitmap bitmap = decode(raw, 1280);
                    if (bitmap == null) return;
                    CACHE.put(url, bitmap);
                    MAIN.post(new Runnable() {
                        @Override
                        public void run() {
                            target.setImageBitmap(bitmap);
                            if (onLoaded != null) onLoaded.run();
                        }
                    });
                } catch (Exception ignored) {
                    // 单张图失败就留底色，不影响整面墙
                }
            }
        });
    }

    private static Bitmap decode(byte[] raw, int maxWidth) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
        int sample = 1;
        while (bounds.outWidth / sample > maxWidth) sample *= 2;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = sample;
        return BitmapFactory.decodeByteArray(raw, 0, raw.length, options);
    }

    /** 全屏看图：左右切换同一件作品的其他照片，按返回退出 */
    private static void showLightbox(Activity activity, JSONArray works, int workIndex, String server) {
        JSONObject work = works.optJSONObject(workIndex);
        if (work == null) return;
        JSONArray images = work.optJSONArray("images");
        if (images == null || images.length() == 0) return;

        final Dialog dialog = new Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        FrameLayout root = new FrameLayout(activity);
        root.setBackgroundColor(0xFF120E0A);
        final ImageView image = new ImageView(activity);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        root.addView(image, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout bar = Ui.row(activity);
        bar.setPadding(Ui.dp(activity, 24), Ui.dp(activity, 12),
                Ui.dp(activity, 24), Ui.dp(activity, 12));
        bar.setBackgroundColor(0x66000000);
        TextView title = Ui.text(activity, work.optString("title") + " · " + work.optString("date"),
                13f, Color.WHITE, true);
        bar.addView(title, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        final TextView counter = Ui.text(activity, "", 11f, 0xFFE6D9C8, false);
        bar.addView(counter);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        barParams.gravity = Gravity.TOP;
        root.addView(bar, barParams);

        final int[] imageIndex = {0};
        final Runnable render = new Runnable() {
            @Override
            public void run() {
                load(image, Api.absolute(server, images.optString(imageIndex[0])));
                String imagePart = images.length() > 1
                        ? " · 图 " + (imageIndex[0] + 1) + "/" + images.length() : "";
                counter.setText("第 " + (workIndex + 1) + "/" + works.length() + " 件" + imagePart);
            }
        };
        render.run();

        root.setFocusableInTouchMode(true);
        root.setOnKeyListener(new View.OnKeyListener() {
            @Override
            public boolean onKey(View view, int keyCode, KeyEvent event) {
                if (event.getAction() != KeyEvent.ACTION_DOWN) return false;
                if (keyCode == KeyEvent.KEYCODE_DPAD_RIGHT || keyCode == KeyEvent.KEYCODE_MEDIA_NEXT) {
                    if (workIndex + 1 >= works.length()) return true;
                    dialog.dismiss();
                    showLightbox(activity, works, workIndex + 1, server);
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_LEFT || keyCode == KeyEvent.KEYCODE_MEDIA_PREVIOUS) {
                    if (workIndex <= 0) return true;
                    dialog.dismiss();
                    showLightbox(activity, works, workIndex - 1, server);
                    return true;
                }
                // 一件作品有多张图时，上下键在同一件里翻图
                if (images.length() > 1
                        && (keyCode == KeyEvent.KEYCODE_DPAD_DOWN || keyCode == KeyEvent.KEYCODE_DPAD_UP)) {
                    imageIndex[0] = (imageIndex[0] + (keyCode == KeyEvent.KEYCODE_DPAD_DOWN ? 1 : -1)
                            + images.length()) % images.length();
                    render.run();
                    return true;
                }
                return false;
            }
        });
        root.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                dialog.dismiss();
            }
        });

        dialog.setContentView(root);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
            window.setFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        dialog.show();
        root.requestFocus();
    }

    private static void playVideo(final Activity activity, String title, String url) {
        if (url == null || url.isEmpty()) return;
        final Dialog dialog = new Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        FrameLayout root = new FrameLayout(activity);
        root.setBackgroundColor(Color.BLACK);

        final VideoView video = new VideoView(activity);
        video.setVideoPath(url);
        video.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override
            public void onPrepared(MediaPlayer player) {
                player.setVolume(0f, 0f);
                video.start();
            }
        });
        video.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override
            public boolean onError(MediaPlayer player, int what, int extra) {
                dialog.dismiss();
                android.widget.Toast.makeText(activity, "这段录屏电视播不了，请在电脑端查看",
                        android.widget.Toast.LENGTH_LONG).show();
                return true;
            }
        });
        root.addView(video, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        TextView caption = Ui.text(activity, "🎬 " + title + "（按返回退出）", 12f, Color.WHITE, true);
        caption.setPadding(Ui.dp(activity, 24), Ui.dp(activity, 14),
                Ui.dp(activity, 24), Ui.dp(activity, 14));
        caption.setBackgroundColor(0x66000000);
        FrameLayout.LayoutParams captionParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        captionParams.gravity = Gravity.TOP | Gravity.START;
        root.addView(caption, captionParams);

        root.setFocusableInTouchMode(true);
        root.setOnKeyListener(new View.OnKeyListener() {
            @Override
            public boolean onKey(View view, int keyCode, KeyEvent event) {
                if (event.getAction() == KeyEvent.ACTION_DOWN
                        && (keyCode == KeyEvent.KEYCODE_BACK || keyCode == KeyEvent.KEYCODE_ESCAPE)) {
                    video.stopPlayback();
                    dialog.dismiss();
                    return true;
                }
                return false;
            }
        });

        dialog.setContentView(root);
        dialog.setOnDismissListener(new android.content.DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(android.content.DialogInterface di) {
                video.stopPlayback();
            }
        });
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
        }
        dialog.show();
        root.requestFocus();
    }
}
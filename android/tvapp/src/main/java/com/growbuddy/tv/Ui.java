package com.growbuddy.tv;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 一套极简的手写设计系统：暖奶油底 + 白色圆角卡片 + 珊瑚色强调。
 * 全部用 GradientDrawable 画，不依赖任何图片资源，电视上也清晰。
 */
final class Ui {

    // 以下色值全部抄自投屏 src/tv/styles/tokens.css，改就一起改，别单独调
    static final int INK = 0xFF33261C;
    static final int INK_SOFT = 0xFF6B5747;
    static final int MUTED = 0xFF9B8775;
    static final int CARD = 0xFFFFFFFF;
    static final int CARD_SOFT = 0xFFFFF4E8;
    static final int LINE = 0xFFF0E1D1;
    static final int LINE_SOFT = 0xFFF7E9D9;
    static final int TRACK = 0xFFF6E8D6;
    static final int CORAL = 0xFFF97316;
    static final int CORAL_SOFT = 0xFFFFEDD5;
    static final int GOLD = 0xFFF5B942;
    static final int GOLD_SOFT = 0xFFFFF3D6;
    static final int GREEN = 0xFF34A853;
    static final int GREEN_SOFT = 0xFFE3F6E8;
    static final int BLUE = 0xFF3B82F6;
    static final int BLUE_SOFT = 0xFFE7EFFF;
    static final int PINK = 0xFFEC4899;
    static final int PINK_SOFT = 0xFFFFE4F1;
    static final int VIOLET = 0xFF8768D3;

    /** 投屏的 --bg / --bg-2：整页从奶油白过渡到浅杏 */
    static final int BG = 0xFFFFF8EF;
    static final int BG_2 = 0xFFFFEEDD;

    /** 投屏里 1vmin 在 1080p 上等于 5.4dp，凡是照着 CSS 抄尺寸都用它换算 */
    static float vm(float vmin) {
        return vmin * 5.4f;
    }

    private Ui() {}

    static float density(Context context) {
        return context.getResources().getDisplayMetrics().density;
    }

    static int dp(Context context, float value) {
        return Math.round(value * density(context));
    }

    static int sp(Context context, float value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_SP, value, context.getResources().getDisplayMetrics()));
    }

    static GradientDrawable box(int color, float radiusDp, int strokeColor, float strokeDp, Context context) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(context, radiusDp));
        if (strokeColor != 0) {
            drawable.setStroke(Math.max(1, dp(context, strokeDp)), strokeColor);
        }
        return drawable;
    }

    static GradientDrawable box(int color, float radiusDp, Context context) {
        return box(color, radiusDp, 0, 0, context);
    }

    static GradientDrawable gradient(int from, int to, float radiusDp, Context context) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[] {from, to});
        drawable.setCornerRadius(dp(context, radiusDp));
        return drawable;
    }

    /** 竖向渐变：整页底色从暖白过渡到浅杏，比纯色平涂更有层次 */
    static GradientDrawable gradientV(int from, int to, Context context) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {from, to});
        return drawable;
    }

    /** 往白色方向提亮，用来做渐变柱、渐变按钮 */
    static int lighten(int color, float factor) {
        float safe = Math.max(0f, Math.min(1f, factor));
        int r = Math.round(Color.red(color) + (255 - Color.red(color)) * safe);
        int g = Math.round(Color.green(color) + (255 - Color.green(color)) * safe);
        int b = Math.round(Color.blue(color) + (255 - Color.blue(color)) * safe);
        return Color.rgb(r, g, b);
    }

    static LinearLayout col(Context context) {
        LinearLayout layout = new LinearLayout(context);
        layout.setOrientation(LinearLayout.VERTICAL);
        return layout;
    }

    static LinearLayout row(Context context) {
        LinearLayout layout = new LinearLayout(context);
        layout.setOrientation(LinearLayout.HORIZONTAL);
        layout.setGravity(Gravity.CENTER_VERTICAL);
        return layout;
    }

    static TextView text(Context context, String value, float sizeSp, int color, boolean bold) {
        TextView view = new TextView(context);
        view.setText(value == null ? "" : value);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        view.setTextColor(color);
        view.setIncludeFontPadding(false);
        // 数字用等宽字形，0/54、67% 这类数字不会忽宽忽窄
        try {
            view.setFontFeatureSettings("'tnum' 1, 'lnum' 1");
        } catch (Throwable ignored) {
        }
        // 小字松一点更透气，大标题收一点更像标题
        if (sizeSp <= 12.5f) {
            view.setLetterSpacing(0.02f);
        } else if (sizeSp >= 19f) {
            view.setLetterSpacing(-0.015f);
        }
        if (bold) {
            view.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        }
        return view;
    }

    static TextView label(Context context, String value) {
        return text(context, value, 11.5f, MUTED, false);
    }

    static TextView title(Context context, String value) {
        return text(context, value, 17f, INK, true);
    }

    /** 白卡片：圆角 + 细描边 + 内边距，统一所有板块的骨架 */
    static LinearLayout card(Context context, float paddingDp, float radiusDp) {
        LinearLayout card = col(context);
        card.setBackground(boardBg(context, radiusDp));
        card.setPadding(dp(context, paddingDp), dp(context, paddingDp),
                dp(context, paddingDp), dp(context, paddingDp));
        card.setElevation(dp(context, 4f));
        return card;
    }

    /**
     * 投屏 .tb-card 的底：白色竖向渐变（纯白 → 极浅奶白）+ 一圈近乎白的描边。
     * 比纯色平涂多一点纸感，又不会像灰底卡那样显脏。
     */
    static GradientDrawable boardBg(Context context, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFFFFFF, 0xFFFFFAF3});
        drawable.setCornerRadius(dp(context, radiusDp));
        drawable.setStroke(Math.max(1, dp(context, 1)), 0xF2FFFFFF);
        return drawable;
    }

    /** 投屏 .tb-card 的底 + 右上角一层孩子色的柔光（没有径向渐变 API，用左上到右上的斜向渐变近似） */
    static GradientDrawable glowBg(Context context, float radiusDp, int soft) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.RIGHT_LEFT,
                new int[] {alpha(soft, 0.55f), 0xFFFFFFFF, 0xFFFFFAF5});
        drawable.setCornerRadius(dp(context, radiusDp));
        drawable.setStroke(Math.max(1, dp(context, 1)), alpha(CORAL, 0.10f));
        return drawable;
    }

    /** 投屏 .tb-card-head：浅底圆角小图标 + 卡名 + 右侧说明，各频道统一用这个头 */
    static LinearLayout cardHead(Context context, String emoji, String title, String right) {
        LinearLayout head = row(context);
        if (emoji != null && !emoji.isEmpty()) {
            TextView icon = text(context, safeEmoji(context, emoji, "•"), vm(1.5f), INK, false);
            icon.setGravity(Gravity.CENTER);
            icon.setBackground(box(0xFFFFF4E8, vm(1.1f), context));
            int size = dp(context, vm(2.9f));
            head.addView(icon, new LinearLayout.LayoutParams(size, size));
            head.addView(new View(context), new LinearLayout.LayoutParams(dp(context, vm(0.85f)), 1));
        }
        head.addView(strong(context, title, vm(1.26f), 0xFF5D422E),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            TextView rightView = text(context, right, vm(1.02f), 0xFFA18974, false);
            rightView.setSingleLine(true);
            head.addView(rightView);
        }
        return head;
    }

    /** 投屏卡片里那种浅底小格（任务行、看点条、指标格都用它） */
    static GradientDrawable tileBg(Context context) {
        return box(0xC7FFFCF6, vm(1.1f), 0xD9F6E3C8, 1f, context);
    }

    /** 已完成 / 弱化态的浅绿小格 */
    static GradientDrawable tileDoneBg(Context context) {
        return box(0xB8F0FDF4, vm(1.1f), 0xCCBBF7D0, 1f, context);
    }

    /** 投屏的 800 字重：Android 上没有变量字体，用黑体最接近 */
    static TextView strong(Context context, String value, float sizeSp, int color) {
        TextView view = text(context, value, sizeSp, color, false);
        view.setTypeface(Typeface.DEFAULT_BOLD);
        return view;
    }

    /** 投屏 .tb-chip / 各类小胶囊：浅底 + 细边 + 圆角，靠 padding 撑出体积 */
    static LinearLayout chipBox(Context context, float radiusDp, int bg, int stroke, float padHDp, float padVDp) {
        LinearLayout box = row(context);
        box.setBackground(box(bg, radiusDp, stroke, 1f, context));
        box.setPadding(dp(context, padHDp), dp(context, padVDp),
                dp(context, padHDp), dp(context, padVDp));
        return box;
    }

    /**
     * 虚线分隔（投屏 .tb-child-foot 的 border-top: dashed）。
     * GradientDrawable 画不了虚线，这里用一个自绘 View 铺过去。
     */
    static View dashed(Context context, int color) {
        View view = new View(context) {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(Canvas canvas) {
                float ctxDensity = getResources().getDisplayMetrics().density;
                paint.setStyle(Paint.Style.STROKE);
                paint.setColor(color);
                paint.setStrokeWidth(Math.max(1f, ctxDensity));
                paint.setPathEffect(new DashPathEffect(
                        new float[] {3f * ctxDensity, 3f * ctxDensity}, 0));
                canvas.drawLine(0, getHeight() / 2f, getWidth(), getHeight() / 2f, paint);
            }
        };
        view.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(context, 1.5f))));
        return view;
    }

    /** 状态胶囊：连通性、标记这类短状态统一用它，比裸文字更像一个组件 */
    static TextView pill(Context context, String value, int fg, int bg) {
        TextView view = text(context, value, 10.5f, fg, true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(dp(context, 9), dp(context, 4), dp(context, 10), dp(context, 4));
        view.setBackground(box(bg, 11f, context));
        return view;
    }

    /** 图标式的圆形色块（放 emoji 或数字） */
    static TextView badge(Context context, String glyph, int bg, int fg, float diameterDp, float sizeSp) {
        TextView view = text(context, safeEmoji(context, glyph, "🏅"), sizeSp, fg, true);
        view.setGravity(Gravity.CENTER);
        int size = dp(context, diameterDp);
        view.setLayoutParams(new LinearLayout.LayoutParams(size, size));
        view.setBackground(box(bg, diameterDp / 2f, context));
        return view;
    }

    /**
     * Android 9 的系统字体里没有 Emoji 12 之后的字（🪁🫧🦥 这类），
     * 直接画出来是一个看不见的空圈。这里用 hasGlyph 探一下，缺字就给个通用图标兜底。
     */
    static String safeEmoji(Context context, String glyph, String fallback) {
        if (glyph == null || glyph.trim().isEmpty()) return fallback;
        try {
            android.graphics.Paint paint = new android.graphics.Paint();
            if (!paint.hasGlyph(glyph)) return fallback;
        } catch (Throwable ignored) {
        }
        return glyph;
    }

    /** 统计胶囊：大数字 + 小标题，横向排开 */
    static LinearLayout stat(Context context, String value, String caption, int accent, int accentSoft) {
        LinearLayout box = col(context);
        box.setBackground(box(accentSoft, 16f, context));
        box.setPadding(dp(context, 14), dp(context, 11), dp(context, 14), dp(context, 11));
        TextView number = text(context, value, 22f, accent, true);
        TextView label = text(context, caption, 11.5f, MUTED, false);
        label.setPadding(0, dp(context, 3), 0, 0);
        box.addView(number);
        box.addView(label);
        return box;
    }

    /** 关掉系统自带的焦点框：我们自己用底色 + 描边表达焦点，系统那圈虚线在电视上很脏 */
    static void noDefaultHighlight(View view) {
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            view.setDefaultFocusHighlightEnabled(false);
        }
    }

    /** 焦点态：底色变化 + 轻微放大 + 抬高一级阴影，遥控器方向键走过去有"浮起来"的手感 */
    static void focusable(final View view, final GradientDrawable normal, final GradientDrawable focused) {
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);
        noDefaultHighlight(view);
        view.setBackground(normal);
        final float baseElevation = view.getElevation();
        view.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override
            public void onFocusChange(View target, boolean hasFocus) {
                target.setBackground(hasFocus ? focused : normal);
                target.animate()
                        .scaleX(hasFocus ? 1.03f : 1f)
                        .scaleY(hasFocus ? 1.03f : 1f)
                        .translationZ(hasFocus ? dp(target.getContext(), 6f) : 0f)
                        .setDuration(140)
                        .setInterpolator(new android.view.animation.DecelerateInterpolator())
                        .start();
            }
        });
        if (baseElevation > 0f) view.setElevation(baseElevation);
    }

    static View spacer(Context context, int widthDp, int heightDp) {
        View view = new View(context);
        view.setLayoutParams(new LinearLayout.LayoutParams(dp(context, widthDp), dp(context, heightDp)));
        return view;
    }

    static LinearLayout.LayoutParams lp(int width, int height) {
        return new LinearLayout.LayoutParams(width, height);
    }

    static LinearLayout.LayoutParams weight(float ratio) {
        return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, ratio);
    }

    /** 卡片内部的发丝分隔线，统一各处「标题—内容」之间的呼吸 */
    static View divider(Context context) {
        View view = new View(context);
        view.setBackgroundColor(LINE);
        view.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(context, 1))));
        return view;
    }

    /** 统一的卡片小标题：emoji + 标题 + 右侧说明，下面跟一条发丝线 */
    static LinearLayout sectionHead(Context context, String emoji, String title, String right) {
        LinearLayout head = row(context);
        if (emoji != null && !emoji.isEmpty()) {
            head.addView(badge(context, emoji, 0xFFFFF4E7, MUTED, 28f, 14f));
            LinearLayout.LayoutParams gap = new LinearLayout.LayoutParams(dp(context, 9), 1);
            head.addView(new View(context), gap);
        }
        TextView titleView = text(context, title, 15f, INK, true);
        head.addView(titleView, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (right != null && !right.isEmpty()) {
            head.addView(text(context, right, 10.5f, MUTED, false));
        }
        return head;
    }

    static void margin(View view, Context context, int left, int top, int right, int bottom) {
        ViewGroup.LayoutParams params = view.getLayoutParams();
        if (params instanceof LinearLayout.LayoutParams) {
            LinearLayout.LayoutParams target = (LinearLayout.LayoutParams) params;
            target.setMargins(dp(context, left), dp(context, top), dp(context, right), dp(context, bottom));
            view.setLayoutParams(target);
        }
    }

    /** 进度条：底槽 + 渐变填充，宽度按比例 */
    static View progress(Context context, float ratio, int color, float heightDp) {
        LinearLayout track = row(context);
        track.setBackground(box(TRACK, heightDp / 2f, context));
        View fill = new View(context);
        float safe = Math.max(0f, Math.min(1f, ratio));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                0, dp(context, heightDp), Math.max(0.001f, safe));
        fill.setLayoutParams(params);
        fill.setBackground(gradient(color, lighten(color, 0.28f), heightDp / 2f, context));
        track.addView(fill);
        float rest = 1f - safe;
        if (rest > 0.001f) {
            View gap = new View(context);
            gap.setLayoutParams(new LinearLayout.LayoutParams(0, dp(context, heightDp), rest));
            track.addView(gap);
        }
        return track;
    }

    /** 底部渐隐遮罩：图片上的标题压在这层上，比一条硬边黑条自然 */
    static GradientDrawable scrim(Context context) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.BOTTOM_TOP,
                new int[] {0xD0000000, 0x8A000000, 0x00000000});
        return drawable;
    }

    static int colorFor(String key) {
        if (key == null) return CORAL;
        switch (key) {
            case "gold": return GOLD;
            case "green": return GREEN;
            case "blue": return BLUE;
            case "violet": return VIOLET;
            default: return CORAL;
        }
    }

    static int softFor(String key) {
        if (key == null) return CORAL_SOFT;
        switch (key) {
            case "gold": return GOLD_SOFT;
            case "green": return GREEN_SOFT;
            case "blue": return BLUE_SOFT;
            case "violet": return 0xFFF0EAFB;
            default: return CORAL_SOFT;
        }
    }

    static int alpha(int color, float factor) {
        return Color.argb(Math.round(255 * factor), Color.red(color), Color.green(color), Color.blue(color));
    }
}
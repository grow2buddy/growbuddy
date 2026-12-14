package com.growbuddy.tv;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Random;

/**
 * 一套极简的手写设计系统：暖奶油底 + 白色圆角卡片 + 珊瑚色强调。
 * 全部用 GradientDrawable 画，不依赖任何图片资源，电视上也清晰。
 */
final class Ui {

    // 以下色值全部抄自投屏 src/tv/styles/tokens.css，改就一起改，别单独调
    static final int INK = 0xFF33261C;
    static final int INK_SOFT = 0xFF6B5747;
    static final int MUTED = 0xFF7A6552;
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

    /** 投屏的 --bg / --bg-2：整页从奶油白过渡到浅杏
     *  卡通皮肤：底色再暖一点，白卡才衬得出"贴纸"的感觉 */
    static final int BG = 0xFFFFFAF0;
    static final int BG_2 = 0xFFFFE7CC;

    /** 卡通描边：卡片、胶囊、页脚都用这支深棕，替代原来的近白细边 */
    static final int INK_LINE = 0x5C502F18;
    static final int INK_LINE_STRONG = 0x66502F18;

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

    /** 清晰度专项：这台电视只往面板输出 1080p，界面画完还要被放大两倍，
     *  字号太小（12px 以下）放大后笔画就糊成一片。所以在这里统一抬一档，
     *  并卡一条底线——任何文字不小于 1.15vmin（约 12.4px）。
     *  收口在这一处，比改 100 多个调用点安全。 */
    static float typeScale(float vmin) {
        if (vmin < 1.15f) return 1.15f;
        if (vmin < 1.5f) return 1.55f;
        if (vmin < 1.75f) return 1.78f;
        if (vmin < 2.1f) return 2.05f;
        if (vmin < 2.6f) return 2.42f;
        if (vmin < 3.2f) return 2.95f;
        return vmin * 1.06f;
    }

    static TextView text(Context context, String value, float sizeSp, int color, boolean bold) {
        TextView view = new TextView(context);
        sizeSp = typeScale(sizeSp);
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
            view.setTypeface(roundedTypeface(context));
        }
        return view;
    }

    /** 卡通皮肤：所有加粗字统一换成圆体，标题/数字立刻"软"下来。
     *  系统没有 sans-serif-rounded 时 create() 会自动退回默认字体，不会崩。 */
    static Typeface roundedTypeface(Context context) {
        if (roundedCache == null) {
            Typeface face = null;
            try {
                face = Typeface.create("sans-serif-rounded", Typeface.BOLD);
            } catch (Throwable ignored) {
            }
            if (face == null || face.equals(Typeface.DEFAULT) || face.equals(Typeface.DEFAULT_BOLD)) {
                face = Typeface.create("sans-serif", Typeface.BOLD);
            }
            roundedCache = face;
        }
        return roundedCache;
    }

    private static Typeface roundedCache;

    /** 圆体常规字重：正文/任务名用这支，整屏字体气质才一致 */
    static Typeface roundedPlain(Context context) {
        if (roundedPlainCache == null) {
            Typeface face = null;
            try {
                face = Typeface.create("sans-serif-rounded", Typeface.NORMAL);
            } catch (Throwable ignored) {
            }
            if (face == null) face = Typeface.DEFAULT;
            roundedPlainCache = face;
        }
        return roundedPlainCache;
    }

    private static Typeface roundedPlainCache;

    /** 卡通空态：一枚圆形贴纸图标（带两粒小彩点）+ 标题 + 一句引导。
     *  空白频道原来只有一行灰字，像"加载失败"；换成这组之后，空屏也有画面。 */
    static LinearLayout emptyHero(Context ctx, String emoji, String title, String hint, int accent) {
        return emptyHero(ctx, emoji, title, hint, accent, 1f);
    }

    /** 同款空态，scale 用来塞进矮卡片（成长瞬间那块只有一百多像素高） */
    static LinearLayout emptyHero(Context ctx, String emoji, String title, String hint, int accent,
                                  float scale) {
        LinearLayout box = col(ctx);
        box.setGravity(Gravity.CENTER_HORIZONTAL);

        FrameLayout stage = new FrameLayout(ctx);
        // 有手绘插画的用插画贴纸，认不出来才回落成 emoji 文字
        int art = artFor(emoji);
        float size = (art != 0 ? vm(13.5f) : vm(9f)) * scale;
        View disc = new View(ctx);
        GradientDrawable discBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {alpha(accent, art != 0 ? 0.15f : 0.2f), alpha(accent, 0.06f)});
        discBg.setShape(GradientDrawable.OVAL);
        discBg.setStroke(Math.max(2, dp(ctx, 2f)), alpha(accent, 0.55f));
        disc.setBackground(discBg);
        stage.addView(disc, new FrameLayout.LayoutParams(
                dp(ctx, size), dp(ctx, size)));

        if (art != 0) {
            ImageView artView = new ImageView(ctx);
            artView.setImageResource(art);
            artView.setScaleType(ImageView.ScaleType.FIT_CENTER);
            int inset = Math.round(dp(ctx, size) * 0.06f);
            FrameLayout.LayoutParams artParams = new FrameLayout.LayoutParams(
                    dp(ctx, size) - inset * 2, dp(ctx, size) - inset * 2);
            artParams.gravity = Gravity.CENTER;
            stage.addView(artView, artParams);
        } else {
            TextView icon = text(ctx, safeEmoji(ctx, emoji, "•"), vm(4.2f), INK, false);
            icon.setGravity(Gravity.CENTER);
            FrameLayout.LayoutParams iconParams = new FrameLayout.LayoutParams(
                    dp(ctx, size), dp(ctx, size));
            stage.addView(icon, iconParams);
        }

        // 两粒小彩点：一枚在左上、一枚在右下，给这枚贴纸一点"手绘插画"的呼吸
        View dotA = new View(ctx);
        GradientDrawable dotABg = new GradientDrawable();
        dotABg.setShape(GradientDrawable.OVAL);
        dotABg.setColor(alpha(GOLD, 0.75f));
        dotA.setBackground(dotABg);
        int dotSize = dp(ctx, vm(1.05f));
        FrameLayout.LayoutParams dotAParams = new FrameLayout.LayoutParams(dotSize, dotSize);
        dotAParams.gravity = Gravity.TOP | Gravity.START;
        dotAParams.leftMargin = dp(ctx, vm(-0.3f));
        dotAParams.topMargin = dp(ctx, vm(0.5f));
        stage.addView(dotA, dotAParams);

        View dotB = new View(ctx);
        GradientDrawable dotBBg = new GradientDrawable();
        dotBBg.setShape(GradientDrawable.OVAL);
        dotBBg.setColor(alpha(accent, 0.5f));
        dotB.setBackground(dotBBg);
        FrameLayout.LayoutParams dotBParams = new FrameLayout.LayoutParams(dotSize, dotSize);
        dotBParams.gravity = Gravity.BOTTOM | Gravity.END;
        dotBParams.rightMargin = dp(ctx, vm(-0.2f));
        dotBParams.bottomMargin = dp(ctx, vm(0.9f));
        stage.addView(dotB, dotBParams);

        box.addView(stage, new LinearLayout.LayoutParams(
                dp(ctx, size), dp(ctx, size)));

        if (title != null && !title.isEmpty()) {
            TextView titleView = strong(ctx, title, vm(1.85f) * scale, 0xFF5D422E);
            titleView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            titleParams.setMargins(0, dp(ctx, vm(1.1f) * scale), 0, 0);
            box.addView(titleView, titleParams);
        }
        if (hint != null && !hint.isEmpty()) {
            TextView hintView = text(ctx, hint, vm(1.12f) * scale, 0xFF7A6552, false);
            hintView.setGravity(Gravity.CENTER);
            hintView.setPadding(dp(ctx, vm(2f) * scale), dp(ctx, vm(0.55f) * scale),
                    dp(ctx, vm(2f)), 0);
            box.addView(hintView, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        return box;
    }

    /** emoji → 手绘贴纸资源。客户端头像和空态图标共用一张对照表，认不出来就返回 0 */
    static int artFor(String emoji) {
        if (emoji == null) return 0;
        String key = emoji.trim().replace("\uFE0F", "").replace("\u200D", "");
        switch (key) {
            case "🦊": return R.drawable.av_fox;
            case "🐰": return R.drawable.av_rabbit;
            case "🐻": return R.drawable.av_bear;
            case "🐼": return R.drawable.av_panda;
            case "🐯": return R.drawable.av_tiger;
            case "🦁": return R.drawable.av_lion;
            case "🐨": return R.drawable.av_koala;
            case "🐸": return R.drawable.av_frog;
            case "🦄": return R.drawable.av_unicorn;
            case "🐙": return R.drawable.av_octopus;
            case "📚": return R.drawable.em_books;
            case "📝": return R.drawable.em_score;
            case "📈": return R.drawable.em_chart;
            case "🏅": return R.drawable.em_medal;
            case "🌱": return R.drawable.em_sprout;
            case "🌙": return R.drawable.em_moon;
            case "🖼": return R.drawable.em_photo;
            case "🎬": return R.drawable.em_clip;
            case "🌤": return R.drawable.em_cloudsun;
            default: return 0;
        }
    }

    /**
     * 手绘角色头像：同色淡底圆盘 + 一圈学生色描边，里面坐一只绘本风小动物。
     * 客户端存的是 emoji，这里换成画好的插画；对不上号就还是画 emoji。
     */
    static View avatar(Context ctx, String emoji, float sizeDp, int accent) {
        int art = artFor(emoji);
        FrameLayout wrap = new FrameLayout(ctx);

        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        int soft = alpha(accent, art != 0 ? 0.2f : 0.26f);
        bg.setColors(new int[] {lighten(soft, 0.35f), soft});
        bg.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        bg.setGradientCenter(0.5f, 0.35f);
        bg.setGradientRadius(dp(ctx, sizeDp) / 2f);
        bg.setStroke(Math.max(2, dp(ctx, 2.4f)), alpha(accent, 0.55f));
        wrap.setBackground(bg);

        if (art != 0) {
            ImageView view = new ImageView(ctx);
            view.setImageResource(art);
            view.setScaleType(ImageView.ScaleType.FIT_CENTER);
            int inset = Math.round(dp(ctx, sizeDp) * 0.11f);
            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
            params.setMargins(inset, inset, inset, inset);
            wrap.addView(view, params);
        } else {
            TextView view = text(ctx, safeEmoji(ctx, emoji, "🙂"), sizeDp * 0.52f, INK, false);
            view.setGravity(Gravity.CENTER);
            wrap.addView(view, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        }
        return wrap;
    }

    /** 手绘的第二道铅笔线：底色外面再套一圈内缩的细描边，边不像软件画的那么"干净" */
    static Drawable sketch(Drawable base, Context ctx, float radiusDp) {
        GradientDrawable inner = new GradientDrawable();
        inner.setColor(Color.TRANSPARENT);
        inner.setCornerRadius(dp(ctx, Math.max(2f, radiusDp - 2.4f)));
        inner.setStroke(Math.max(1, dp(ctx, 0.8f)), 0x2E502F18);
        LayerDrawable layered = new LayerDrawable(new Drawable[] {base, inner});
        int pad = dp(ctx, 2.6f);
        layered.setLayerInset(1, pad, pad, pad, pad);
        return layered;
    }

    /** 绘本天空：几朵手绘云飘在最底层，空频道和页面缝隙里能看到，有卡片时藏在卡后 */
    static View cloudLayer(final Context ctx) {
        return new View(ctx) {
            private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
            private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(Canvas canvas) {
                int w = getWidth();
                int h = getHeight();
                if (w <= 0 || h <= 0) return;
                fill.setStyle(Paint.Style.FILL);
                fill.setColor(0x86FFFFFF);
                line.setStyle(Paint.Style.STROKE);
                line.setStrokeWidth(dp(ctx, 1.6f));
                line.setStrokeCap(Paint.Cap.ROUND);
                line.setColor(0x1F502F18);

                // 第一朵原本压在最左上角，空频道（作品展厅）上会从标题背后顶出一个半截圆角，
                // 像卡片被切了一块；下移到标题带以下、左中留白里，只在没卡片的页面上露出来
                drawCloud(canvas, w * 0.32f, h * 0.30f, w * 0.19f, 11);
                drawCloud(canvas, w * 0.74f, h * 0.075f, w * 0.15f, 23);
                drawCloud(canvas, w * 0.26f, h * 0.63f, w * 0.26f, 37);
                drawCloud(canvas, w * 0.12f, h * 0.88f, w * 0.18f, 41);
                drawCloud(canvas, w * 0.93f, h * 0.80f, w * 0.22f, 53);
            }

            private void drawCloud(Canvas canvas, float cx, float cy, float width, int seed) {
                Path path = cloudPath(cx, cy, width, seed);
                canvas.drawPath(path, fill);
                canvas.drawPath(path, line);
            }
        };
    }

    /** 一朵云的轮廓：几段三次贝塞尔拼出鼓包，控制点加一点随机抖动，像手画的 */
    private static Path cloudPath(float cx, float cy, float width, int seed) {
        float h = width * 0.58f;
        float left = cx - width / 2f;
        float top = cy - h / 2f;
        Random rnd = new Random(seed);
        float jx = 0.012f;
        float jy = 0.025f;

        Path path = new Path();
        path.moveTo(left + 0.10f * width, top + 0.94f * h);
        path.cubicTo(left + 0.005f * width, top + (0.94f + jitter(rnd, jy)) * h,
                left + 0.00f * width, top + 0.58f * h,
                left + 0.15f * width, top + (0.56f + jitter(rnd, jy)) * h);
        path.cubicTo(left + (0.06f + jitter(rnd, jx)) * width, top + 0.30f * h,
                left + 0.28f * width, top + 0.14f * h,
                left + 0.45f * width, top + 0.29f * h);
        path.cubicTo(left + 0.50f * width, top + (0.04f + jitter(rnd, jy)) * h,
                left + 0.77f * width, top + 0.02f * h,
                left + 0.80f * width, top + 0.28f * h);
        path.cubicTo(left + 0.94f * width, top + 0.18f * h,
                left + 1.02f * width, top + 0.44f * h,
                left + 0.89f * width, top + (0.58f + jitter(rnd, jy)) * h);
        path.cubicTo(left + 0.98f * width, top + 0.64f * h,
                left + 0.95f * width, top + 0.94f * h,
                left + 0.80f * width, top + 0.94f * h);
        path.cubicTo(left + 0.60f * width, top + (1.01f + jitter(rnd, jy)) * h,
                left + 0.26f * width, top + 1.01f * h,
                left + 0.10f * width, top + 0.94f * h);
        path.close();
        return path;
    }

    private static float jitter(Random rnd, float amount) {
        return (rnd.nextFloat() - 0.5f) * 2f * amount;
    }

    /** 板块 key → 手绘图标。四格、频道页头、侧栏共用这一套 */
    static int moduleArt(String key) {
        if (key == null) return 0;
        switch (key) {
            case "study": return R.drawable.tv_ic_study;
            case "epic": return R.drawable.tv_ic_epic;
            case "growth": return R.drawable.tv_ic_growth;
            case "gallery": return R.drawable.tv_ic_gallery;
            default: return 0;
        }
    }

    /** 四格顶部的板块图标：有手绘贴纸就用贴纸，没有就还是 emoji + 圆底 */
    static View moduleIcon(Context ctx, String key, String emoji, float sizeDp, int accent) {
        int art = moduleArt(key);
        if (art == 0) {
            TextView view = text(ctx, safeEmoji(ctx, emoji, "•"), vm(1.5f), INK, false);
            view.setGravity(Gravity.CENTER);
            GradientDrawable bg = new GradientDrawable();
            bg.setShape(GradientDrawable.OVAL);
            bg.setColor(alpha(accent, 0.18f));
            bg.setStroke(Math.max(2, dp(ctx, 1.8f)), alpha(accent, 0.5f));
            view.setBackground(bg);
            return view;
        }
        ImageView view = new ImageView(ctx);
        view.setImageResource(art);
        view.setScaleType(ImageView.ScaleType.FIT_CENTER);
        return view;
    }

    /** 频道页头那枚圆角小牌子：手绘图标坐在奶油底上，没有贴纸的频道还是 emoji */
    static View channelBadge(Context ctx, String key, String emoji, float sizeDp, int bg, int accent) {
        int art = moduleArt(key);
        if (art == 0) return badge(ctx, emoji, bg, accent, sizeDp, 20f);
        FrameLayout wrap = new FrameLayout(ctx);
        wrap.setBackground(box(bg, sizeDp * 0.32f, ctx));
        ImageView view = new ImageView(ctx);
        view.setImageResource(art);
        view.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int inset = Math.round(dp(ctx, sizeDp) * 0.2f);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        params.setMargins(inset, inset, inset, inset);
        wrap.addView(view, params);
        return wrap;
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
    static Drawable boardBg(Context context, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFFFFFFF, 0xFFFFF3DF});
        drawable.setCornerRadius(dp(context, radiusDp));
        drawable.setStroke(Math.max(2, dp(context, 2.4f)), INK_LINE);
        return sketch(drawable, context, radiusDp);
    }

    /** 投屏 .tb-card 的底 + 右上角一层孩子色的柔光（没有径向渐变 API，用左上到右上的斜向渐变近似） */
    static GradientDrawable glowBg(Context context, float radiusDp, int soft) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.RIGHT_LEFT,
                new int[] {alpha(soft, 0.62f), 0xFFFFFFFF, 0xFFFFF5E4});
        drawable.setCornerRadius(dp(context, radiusDp));
        drawable.setStroke(Math.max(2, dp(context, 1.6f)), INK_LINE);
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
            TextView rightView = text(context, right, vm(1.02f), 0xFF7A6552, false);
            rightView.setSingleLine(true);
            head.addView(rightView);
        }
        return head;
    }

    /** 投屏卡片里那种浅底小格（任务行、看点条、指标格都用它） */
    static GradientDrawable tileBg(Context context) {
        return box(0xFFFFFFFF, vm(1.6f), INK_LINE, 1.6f, context);
    }

    /** 已完成 / 弱化态的浅绿小格 */
    static GradientDrawable tileDoneBg(Context context) {
        return box(0xFFF0FDF4, vm(1.6f), alpha(GREEN, 0.34f), 1.6f, context);
    }

    /** 投屏的 800 字重：Android 上没有变量字体，用黑体最接近 */
    static TextView strong(Context context, String value, float sizeSp, int color) {
        TextView view = text(context, value, sizeSp, color, false);
        view.setTypeface(roundedTypeface(context));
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

    /** 左上角一层很淡的暖光：整屏是纯线性渐变时容易显得平，加一层柔光就有"灯打在墙上"的层次 */
    static GradientDrawable radialGlow(Context context, int color) {
        return radialGlow(context, color, 0.14f, 0.02f);
    }

    /** 指定光斑中心（0~1 相对位置）：卡通皮肤在底部和右侧各补一团淡糖果色 */
    static GradientDrawable radialGlow(Context context, int color, float cx, float cy) {
        return radialGlow(context, color, cx, cy, 980f);
    }

    /** 指定中心与半径（dp）：小光斑用在小屏/边角，太大会把整页染成色块 */
    static GradientDrawable radialGlow(Context context, int color, float cx, float cy, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        drawable.setGradientCenter(cx, cy);
        drawable.setGradientRadius(Math.max(1f, dp(context, radiusDp)));
        drawable.setColors(new int[] {color, alpha(color, 0f)});
        return drawable;
    }

    /** 两端渐隐的细线：比等实的虚线更像印刷品的分隔线 */
    static GradientDrawable fadeLine(Context context, int color) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {alpha(color, 0f), color, alpha(color, 0f)});
        drawable.setCornerRadius(Math.max(1, dp(context, 1)));
        return drawable;
    }

    /** 暖色阴影：系统默认投影是中性灰，落在奶油底上显脏；换成暖棕后卡片像纸片浮起来 */
    static void warmShadow(View view) {
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            try {
                view.setOutlineSpotShadowColor(0x46A1620A);
                view.setOutlineAmbientShadowColor(0x24A1620A);
            } catch (Throwable ignored) {
                // 个别 ROM 不认这两个属性，退回系统默认即可
            }
        }
    }

    /** 数字等宽：多枚数字并排时宽度一致，读数不会左右跳 */
    static void tabular(TextView view) {
        view.setFontFeatureSettings("tnum");
    }

    /** 两色混合：卡通皮肤里把饱和度高的识别色往深棕里压一点，既卡通又不刺眼 */
    static int mix(int a, int b, float t) {
        float k = Math.max(0f, Math.min(1f, t));
        int aa = (int) (android.graphics.Color.alpha(a) * (1 - k) + android.graphics.Color.alpha(b) * k);
        int rr = (int) (android.graphics.Color.red(a) * (1 - k) + android.graphics.Color.red(b) * k);
        int gg = (int) (android.graphics.Color.green(a) * (1 - k) + android.graphics.Color.green(b) * k);
        int bb = (int) (android.graphics.Color.blue(a) * (1 - k) + android.graphics.Color.blue(b) * k);
        return android.graphics.Color.argb(aa, rr, gg, bb);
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

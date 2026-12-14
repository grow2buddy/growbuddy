package com.growbuddy.tv;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.AttributeSet;
import android.view.View;

/**
 * 两枚极简图表，替代网页里的 ECharts：
 * BarTrend 画近 7 天柱状趋势，SparkLine 画指标折线。
 * 都是纯 Canvas 绘制，没有动画，电视上不会掉帧。
 */
final class Chart {

    private Chart() {}

    /** 近 7 天打卡柱状图：柱子 + 周几 + 今天高亮 */
    static final class BarTrend extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int[] values = new int[0];
        private String[] labels = new String[0];
        private int todayIndex = -1;
        private int accent = Ui.CORAL;

        BarTrend(Context context) {
            super(context);
        }

        void setData(int[] values, String[] labels, int todayIndex, int accent) {
            this.values = values == null ? new int[0] : values;
            this.labels = labels == null ? new String[0] : labels;
            this.todayIndex = todayIndex;
            this.accent = accent;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (values.length == 0) return;
            float width = getWidth();
            float height = getHeight();
            float labelHeight = Ui.dp(getContext(), 15);
            float chartHeight = height - labelHeight - Ui.dp(getContext(), 3);
            float slot = width / values.length;
            float barWidth = Math.min(Ui.dp(getContext(), 18), slot * 0.44f);

            int max = 1;
            for (int value : values) max = Math.max(max, value);

            // 底槽：每条柱子后面都有一道浅色轨道，0 的那天也看得见位置，不会像掉了一根
            for (int i = 0; i < values.length; i++) {
                float centerX = slot * i + slot / 2f;
                paint.setColor(i == todayIndex ? 0xFFF7EDE0 : 0xFFFAF5EE);
                paint.setStyle(Paint.Style.FILL);
                RectF track = new RectF(centerX - barWidth / 2f, 0, centerX + barWidth / 2f, chartHeight);
                canvas.drawRoundRect(track, barWidth / 2f, barWidth / 2f, paint);
            }

            paint.setTextAlign(Paint.Align.CENTER);
            for (int i = 0; i < values.length; i++) {
                float centerX = slot * i + slot / 2f;
                if (values[i] > 0) {
                    float ratio = values[i] / (float) max;
                    float barHeight = Math.max(Ui.dp(getContext(), 8), chartHeight * ratio);
                    float top = chartHeight - barHeight;
                    int base = i == todayIndex ? accent : Ui.alpha(accent, 0.62f);
                    // 柱身做一道竖向渐变，比纯色块更有体积感
                    paint.setShader(new LinearGradient(0, top, 0, chartHeight,
                            Ui.lighten(base, 0.18f), base, Shader.TileMode.CLAMP));
                    paint.setStyle(Paint.Style.FILL);
                    RectF rect = new RectF(centerX - barWidth / 2f, top, centerX + barWidth / 2f, chartHeight);
                    canvas.drawRoundRect(rect, barWidth / 2f, barWidth / 2f, paint);
                    paint.setShader(null);
                } else {
                    // 没打卡的那天：轨道底部点一个小圆点，表示「这天是空的」
                    paint.setColor(0xFFE6D8C7);
                    canvas.drawCircle(centerX, chartHeight - Ui.dp(getContext(), 4),
                            Ui.dp(getContext(), 2.4f), paint);
                }

                paint.setColor(i == todayIndex ? Ui.INK : Ui.MUTED);
                paint.setTextSize(Ui.sp(getContext(), 10.5f));
                paint.setFakeBoldText(i == todayIndex);
                String label = i < labels.length ? labels[i] : "";
                canvas.drawText(label, centerX, height - Ui.dp(getContext(), 1), paint);
                paint.setFakeBoldText(false);
            }
        }
    }

    /**
     * 孩子卡片左栏的「近 7 天」微型柱：没有数字、没有周几，只留 7 根胶囊，
     * 今天那根用实色，其余半透明；空的那天保留浅槽，一眼能看出哪天断过。
     * 左栏宽度只有 13vmin 左右，BarTrend 的数字和标签在这个尺寸下会糊在一起，所以单独画一版。
     */
    static final class Spark extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int[] values = new int[0];
        private int todayIndex = -1;
        private int accent = Ui.CORAL;

        Spark(Context context) {
            super(context);
        }

        void setData(int[] values, int todayIndex, int accent) {
            this.values = values == null ? new int[0] : values;
            this.todayIndex = todayIndex;
            this.accent = accent;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            Context ctx = getContext();
            int n = values.length;
            if (n == 0) return;

            float width = getWidth();
            float barBottom = getHeight() - Ui.dp(ctx, 3.2f);
            float gap = Ui.dp(ctx, Ui.vm(0.42f));
            float slot = width / n;
            float barWidth = Math.max(Ui.dp(ctx, 3f), slot - gap);
            float radius = barWidth / 2f;

            int max = 1;
            for (int value : values) max = Math.max(max, value);

            for (int i = 0; i < n; i++) {
                float left = slot * i + gap / 2f;
                float right = left + barWidth;
                boolean today = i == todayIndex;

                paint.setStyle(Paint.Style.FILL);
                paint.setColor(Ui.alpha(accent, today ? 0.24f : 0.11f));
                canvas.drawRoundRect(new RectF(left, 0, right, barBottom), radius, radius, paint);

                if (values[i] > 0) {
                    float ratio = values[i] / (float) max;
                    float barHeight = Math.max(barWidth, (barBottom) * ratio);
                    float top = barBottom - barHeight;
                    paint.setColor(today ? accent : Ui.alpha(accent, 0.62f));
                    canvas.drawRoundRect(new RectF(left, top, right, barBottom), radius, radius, paint);
                }

                if (today) {
                    // 今天用一道描边把整根「框」出来，而不是在底下点个小圆点——那个点在电视上像颗脏东西
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(Ui.dp(ctx, 1.4f));
                    paint.setColor(Ui.alpha(accent, 0.55f));
                    canvas.drawRoundRect(new RectF(left, 0, right, barBottom), radius, radius, paint);
                    paint.setStyle(Paint.Style.FILL);
                }
            }
        }
    }

    /** 环形进度：中间放百分比，外面一圈浅槽，用来替代大号纯文字百分比 */
    static final class Ring extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float ratio;
        private int accent = Ui.CORAL;
        private String center = "";
        private String caption = "";
        // 0 表示按环的直径自适应；首页要跟投屏的 3.6vmin 对齐，会显式传值
        private float numberSp;
        private float labelSp;
        private int trackColor = 0xFFF4E9DB;
        private int numberColor = Ui.INK;

        Ring(Context context) {
            super(context);
        }

        void setData(float ratio, int accent, String center, String caption) {
            this.ratio = Math.max(0f, Math.min(1f, ratio));
            this.accent = accent;
            this.center = center == null ? "" : center;
            this.caption = caption == null ? "" : caption;
            invalidate();
        }

        /** 投屏的环：轨道是极淡的橙色，数字用深棕而不是纯黑 */
        void setStyle(float numberSp, float labelSp, int trackColor, int numberColor) {
            this.numberSp = numberSp;
            this.labelSp = labelSp;
            this.trackColor = trackColor;
            this.numberColor = numberColor;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            Context ctx = getContext();
            float size = Math.min(getWidth(), getHeight());
            float stroke = size * 0.135f;
            float inset = stroke / 2f + Ui.dp(ctx, 1);
            RectF arc = new RectF(inset, inset, size - inset, size - inset);

            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(stroke);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setColor(trackColor);
            canvas.drawArc(arc, 0, 360, false, paint);

            if (ratio > 0.001f) {
                paint.setColor(accent);
                canvas.drawArc(arc, -90, 360 * ratio, false, paint);
            }

            paint.setStyle(Paint.Style.FILL);
            paint.setTextAlign(Paint.Align.CENTER);
            float numberPx = Ui.sp(ctx, numberSp > 0 ? numberSp : size / Ui.density(ctx) * 0.30f);
            float labelPx = Ui.sp(ctx, labelSp > 0 ? labelSp : 10.5f);
            float numHeight = numberPx * 0.74f;
            float labelHeight = caption.isEmpty() ? 0f : labelPx * 0.78f;
            float gap = caption.isEmpty() ? 0f : Ui.dp(ctx, 2.5f);
            float top = size / 2f - (numHeight + gap + labelHeight) / 2f;

            paint.setColor(numberColor);
            paint.setTextSize(numberPx);
            paint.setFakeBoldText(true);
            canvas.drawText(center, size / 2f, top + numHeight, paint);

            if (!caption.isEmpty()) {
                paint.setFakeBoldText(false);
                paint.setTextSize(labelPx);
                paint.setColor(Ui.MUTED);
                canvas.drawText(caption, size / 2f, top + numHeight + gap + labelHeight, paint);
            }
        }
    }

    /**
     * 投屏 .tb-bars：每列「顶部数字 + 柱身 + 底部周几」，没有整条底槽。
     * 今天那根用更暖的橙金渐变，其余是浅橙，靠颜色而不是加粗来区分。
     */
    static final class TvBars extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path barPath = new Path();
        private final RectF barRect = new RectF();
        private int[] values = new int[0];
        private String[] labels = new String[0];
        private int todayIndex = -1;

        TvBars(Context context) {
            super(context);
        }

        void setData(int[] values, String[] labels, int todayIndex) {
            this.values = values == null ? new int[0] : values;
            this.labels = labels == null ? new String[0] : labels;
            this.todayIndex = todayIndex;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            int n = values.length;
            if (n == 0) return;
            Context ctx = getContext();
            float width = getWidth();
            float height = getHeight();

            float numPx = Ui.sp(ctx, Ui.typeScale(Ui.vm(1.05f)));
            float labelPx = Ui.sp(ctx, Ui.typeScale(Ui.vm(0.95f)));
            float numBand = numPx + Ui.dp(ctx, 3);
            float labelBand = labelPx + Ui.dp(ctx, 3);
            float barTop = numBand;
            float barBottom = height - labelBand;
            float barArea = Math.max(Ui.dp(ctx, 4), barBottom - barTop);
            float slot = width / n;
            float barWidth = slot * 0.68f;
            float radiusTop = Ui.vm(0.8f);
            float radiusBottom = Ui.vm(0.35f);

            int max = 1;
            for (int value : values) max = Math.max(max, value);

            paint.setTextAlign(Paint.Align.CENTER);
            for (int i = 0; i < n; i++) {
                float centerX = slot * i + slot / 2f;
                boolean today = i == todayIndex;

                paint.setStyle(Paint.Style.FILL);
                paint.setColor(0xFF7A6552);
                paint.setTextSize(numPx);
                paint.setFakeBoldText(true);
                canvas.drawText(String.valueOf(values[i]), centerX, numBand - Ui.dp(ctx, 1.2f), paint);

                float ratio = values[i] / (float) max;
                float barHeight = Math.max(Ui.dp(ctx, 2.2f), barArea * ratio);
                float top = barBottom - barHeight;
                barRect.set(centerX - barWidth / 2f, top, centerX + barWidth / 2f, barBottom);
                barPath.reset();
                float[] radii = {radiusTop, radiusTop, radiusTop, radiusTop,
                        radiusBottom, radiusBottom, radiusBottom, radiusBottom};
                barPath.addRoundRect(barRect, radii, Path.Direction.CW);

                if (today) {
                    paint.setShader(new LinearGradient(0, top, 0, barBottom,
                            0xFFFBBF24, 0xFFF97316, Shader.TileMode.CLAMP));
                } else {
                    paint.setShader(new LinearGradient(0, top, 0, barBottom,
                            0xFFFDBA74, 0xFFFB923C, Shader.TileMode.CLAMP));
                }
                canvas.drawPath(barPath, paint);
                paint.setShader(null);

                paint.setColor(0xFF8A7361);
                paint.setTextSize(labelPx);
                paint.setFakeBoldText(false);
                String label = i < labels.length ? labels[i] : "";
                // 基线按字体自身的 descent 让位，别用固定 dp：mdpi / 320dpi 上差一截就会把字底切掉
                float labelBaseline = height - paint.getFontMetrics().descent - Ui.dp(ctx, 0.8f);
                canvas.drawText(label, centerX, labelBaseline, paint);
            }
        }
    }

    /**
     * 空态占位曲线：没有测量记录时，用一条极淡的虚拟走势 + 网格把版面撑起来，
     * 让人一眼看出「这里将来会是一张图」，而不是一块空卡片。
     */
    static final class GhostLine extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);

        GhostLine(Context context) {
            super(context);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float width = getWidth();
            float height = getHeight();
            float pad = Ui.dp(getContext(), 6);

            grid.setStyle(Paint.Style.STROKE);
            grid.setStrokeWidth(Ui.dp(getContext(), 1));
            grid.setColor(0xFFF4E8D9);
            grid.setPathEffect(new android.graphics.DashPathEffect(
                    new float[] {Ui.dp(getContext(), 4), Ui.dp(getContext(), 5)}, 0));
            for (int i = 0; i < 3; i++) {
                float y = pad + (height - pad * 2) * i / 2f;
                canvas.drawLine(pad, y, width - pad, y, grid);
            }
            grid.setPathEffect(null);

            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Ui.dp(getContext(), 2f));
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setColor(0xFFF0DDC7);

            float top = pad + (height - pad * 2) * 0.18f;
            float bottom = height - pad - (height - pad * 2) * 0.12f;
            float span = width - pad * 2;
            Path path = new Path();
            float x0 = pad;
            float y0 = bottom;
            path.moveTo(x0, y0);
            float[] ratios = {0.28f, 0.42f, 0.36f, 0.52f, 0.46f};
            float prevX = x0;
            float prevY = y0;
            for (int i = 0; i < ratios.length; i++) {
                float x = pad + span * (i + 1) / (float) (ratios.length + 1);
                float y = bottom - (bottom - top) * ratios[i];
                path.quadTo((prevX + x) / 2f, prevY, x, y);
                prevX = x;
                prevY = y;
            }
            canvas.drawPath(path, paint);

            paint.setStyle(Paint.Style.FILL);
            paint.setColor(0xFFE9D5BC);
            for (int i = 0; i < ratios.length; i++) {
                float x = pad + span * (i + 1) / (float) (ratios.length + 1);
                float y = bottom - (bottom - top) * ratios[i];
                canvas.drawCircle(x, y, Ui.dp(getContext(), 2.2f), paint);
            }
        }
    }

    /** 指标折线：轻底色 + 曲线 + 末点，右上方标当前值 */
    static final class SparkLine extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float[] values = new float[0];
        private int accent = Ui.CORAL;

        SparkLine(Context context) {
            super(context);
        }

        SparkLine(Context context, AttributeSet attrs) {
            super(context, attrs);
        }

        void setData(float[] values, int accent) {
            this.values = values == null ? new float[0] : values;
            this.accent = accent;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (values.length < 2) return;
            float width = getWidth();
            float height = getHeight();
            float pad = Ui.dp(getContext(), 6);
            float min = values[0];
            float max = values[0];
            for (float value : values) {
                min = Math.min(min, value);
                max = Math.max(max, value);
            }
            if (max - min < 0.0001f) {
                min -= 1f;
                max += 1f;
            }
            float span = max - min;

            Path line = new Path();
            Path area = new Path();
            for (int i = 0; i < values.length; i++) {
                float x = pad + (width - pad * 2) * i / (float) (values.length - 1);
                float y = height - pad - (height - pad * 2) * (values[i] - min) / span;
                if (i == 0) {
                    line.moveTo(x, y);
                    area.moveTo(x, height - pad);
                    area.lineTo(x, y);
                } else {
                    line.lineTo(x, y);
                    area.lineTo(x, y);
                }
            }
            area.lineTo(width - pad, height - pad);
            area.close();

            fill.setColor(Ui.alpha(accent, 0.13f));
            fill.setStyle(Paint.Style.FILL);
            canvas.drawPath(area, fill);

            paint.setColor(accent);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Ui.dp(getContext(), 2.2f));
            paint.setStrokeCap(Paint.Cap.ROUND);
            canvas.drawPath(line, paint);

            paint.setStyle(Paint.Style.FILL);
            float lastX = width - pad;
            float lastY = height - pad - (height - pad * 2) * (values[values.length - 1] - min) / span;
            canvas.drawCircle(lastX, lastY, Ui.dp(getContext(), 3.4f), paint);
            paint.setColor(Color.WHITE);
            canvas.drawCircle(lastX, lastY, Ui.dp(getContext(), 1.4f), paint);
        }
    }
}

package com.growbuddy.tv;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * 电视端原生主界面：左侧频道栏 + 右侧内容区，全部用系统 View 搭，没有 WebView。
 *
 * 之所以扔掉 WebView，是因为小米电视的系统内核停在 Chrome 66，
 * 现代 CSS（尤其 flex gap）大面积失效，网页怎么调都「布局凌乱」。
 * 换成原生 View 后，尺寸全部按 dp 算，不再受内核版本影响。
 *
 * 数据仍然来自电脑端局域网接口（/tv-link/*），
 * 地址与令牌存在 SharedPreferences：「server」「token」，电视断电重启后开机自连。
 */
public class MainActivity extends Activity implements ScreenEpic.Host {

    static final String PREFS = "growbuddy";
    static final String KEY_SERVER = "server";
    static final String KEY_TOKEN = "token";
    /** 电脑的稳定标识：记住「上次连的是哪台电脑」，换 IP 也认得出 */
    static final String KEY_SERVER_ID = "serverId";

    private static final String[][] CHANNELS = {
            {"board", "🏡", "今日打卡"},
            {"study", "📚", "学习"},
            {"growth", "🌱", "成长看板"},
            {"epic", "✨", "亲子点亮"},
            {"gallery", "🖼", "作品展厅"}
    };

    /** 有「孩子」维度的频道：会显示孩子切换条 */
    private static final String[] CHILD_CHANNELS = {"study", "growth", "gallery"};

    private static final long RETRY_DELAY_MS = 4000L;
    private static final int MAX_AUTO_RETRY = 6;
    private static final long POLL_INTERVAL_MS = 45_000L;
    /** 心跳间隔：比拉数据的 45 秒更密，断网/电脑休眠能在一分钟内看出来 */
    private static final long HEARTBEAT_MS = 30_000L;
    /** 心跳失败后的重试间隔，短一些，电视开机时网络恢复能马上连回来 */
    private static final long HEARTBEAT_RETRY_MS = 10_000L;

    private final Handler handler = new Handler(Looper.getMainLooper());

    /** 时钟走字用：页头那个 HH:mm 的 TextView 打上这个 tag，定时器按 tag 找回来改文字 */
    static final String CLOCK_TAG = "gb.clock";
    /** 10 秒一跳，切分钟最多晚十秒；比整分对齐简单，也不会漏掉系统时间被校对的场景 */
    private static final long CLOCK_TICK_MS = 10_000L;

    private final Runnable clockTask = new Runnable() {
        @Override
        public void run() {
            refreshClocks(root);
            handler.postDelayed(this, CLOCK_TICK_MS);
        }
    };

    /** 24 小时制 HH:mm，电视上习惯不带上午/下午 */
    static String clockText() {
        return new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
    }

    /** 只找打了 clock tag 的 TextView，重绘页面后不用重新登记 */
    private static void refreshClocks(View view) {
        if (view == null) return;
        if (view instanceof TextView) {
            if (CLOCK_TAG.equals(view.getTag())) {
                ((TextView) view).setText(clockText());
            }
            return;
        }
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                refreshClocks(group.getChildAt(i));
            }
        }
    }

    private int retryCount;
    private int loadSeq;
    private String pollKey = "";

    private String server;
    private String token;

    private int channelIndex;
    private int childIndex;
    private final List<JSONObject> childList = new ArrayList<>();
    private final Map<String, JSONObject> cache = new HashMap<>();

    private FrameLayout root;
    private LinearLayout rail;
    private LinearLayout headerBox;
    private FrameLayout body;
    private TextView statusView;
    private final List<View> railItems = new ArrayList<>();

    private int reportWindow = 0;
    private long reportWindowStart = 0L;

    /** 心跳：电视端主动证明自己还活着，电脑端据此判断「电视在线」 */
    private boolean heartbeatOn;
    private int heartbeatFailures;
    private long lastPongAt;
    private boolean linkOk;
    private String remoteVersionName = "";
    private int remoteVersionCode;
    private FrameLayout overlay;
    /** 局域网自动发现：电脑广播「我在哪」，电视收到就自己连上 */
    private Discovery discovery;
    /** 配对进行中：票据只能换一次，避免同一轮广播触发多次配对 */
    private boolean pairing;
    private String serverId;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);

        buildShell();
        handler.post(clockTask);
        startDiscovery();
        handleIntent(getIntent());
        attachGuard();
    }

    /**
     * 接上看板守护。
     *
     * 家长亲手打开应用 = 解除「按返回退出」留下的暂停；开机广播或守护拉起则只记一笔来源。
     * 守护只负责「被系统清掉 / 被按 HOME 切走后拉回来」，不干预频道切换和 MENU 浮层。
     */
    private void attachGuard() {
        Intent intent = getIntent();
        boolean fromBoot = intent != null && intent.getBooleanExtra("boot", false);
        boolean fromGuard = intent != null && intent.getBooleanExtra("guard", false);
        if (!fromBoot && !fromGuard) {
            TvGuardService.setGuardPaused(this, false);
        }
        TvGuardService.noteBoardShown(this, fromBoot ? "boot" : fromGuard ? "guard" : "manual");
        if (!fromBoot && !fromGuard) return;

        // 开机/守护起来的这一次回报电脑端，日志里能看出「开机广播到了没、几秒接管画面」
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        long bootAt = sp.getLong("lastBootAt", 0L);
        long seconds = bootAt > 0 ? Math.max(0L, (System.currentTimeMillis() - bootAt) / 1000L) : -1L;
        report("info", "boot",
                fromBoot ? "开机广播后看板已接管" : "守护把看板拉回来了",
                "source", fromBoot ? "boot" : "guard",
                "bootAction", sp.getString("lastBootAction", ""),
                "seconds", seconds < 0 ? "未知" : String.valueOf(seconds),
                "guard", TvGuardService.statusText(this));
    }

    @Override
    protected void onResume() {
        super.onResume();
        TvGuardService.noteBoardForeground(this, true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        TvGuardService.noteBoardForeground(this, false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        cache.clear();
        handleIntent(intent);
    }

    // ---------------- 界面骨架 ----------------

    private void buildShell() {
        root = new FrameLayout(this);
        // 和投屏同一个 --bg → --bg-2：奶油白到浅杏
        root.setBackground(Ui.gradientV(0xFFFFFBF5, Ui.BG_2, this));

        // 左上角一层极淡暖光：纯渐变是一整片平涂，加一道柔光后白卡才有"浮起来"的感觉
        View glow = new View(this);
        glow.setBackground(Ui.radialGlow(this, 0x59FFE1B6));
        glow.setClickable(false);
        glow.setFocusable(false);
        root.addView(glow, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 卡通皮肤：底部再压两团很淡的糖果色光斑（薄荷绿 + 樱花粉），
        // 奶油底就有了一点儿童绘本的彩色空气感，又不会抢卡片的戏
        View mint = new View(this);
        mint.setBackground(Ui.radialGlow(this, 0x26A7F3D0, 0.06f, 1.02f, 620f));
        mint.setClickable(false);
        mint.setFocusable(false);
        FrameLayout.LayoutParams mintParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        mintParams.gravity = Gravity.BOTTOM;
        root.addView(mint, mintParams);

        View blush = new View(this);
        blush.setBackground(Ui.radialGlow(this, 0x22FFB3C7, 1.04f, 0.62f, 560f));
        blush.setClickable(false);
        blush.setFocusable(false);
        FrameLayout.LayoutParams blushParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        blushParams.gravity = Gravity.END;
        root.addView(blush, blushParams);

        // 绘本天空：几朵手绘云飘在最底层。有卡片的页只在缝隙里露一角，
        // 空频道（亲子点亮 / 作品展厅空态）上就成了整片天空
        View clouds = Ui.cloudLayer(this);
        clouds.setClickable(false);
        clouds.setFocusable(false);
        root.addView(clouds, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout outer = Ui.row(this);
        outer.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
        root.addView(outer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 左侧导航照投屏 .nav-rail 做：整块是一张半透明白卡，选中项是白渐变 + 左侧一根细橙条。
        // 之前那个橙色实心块太抢眼，整屏的视觉重心会被拽到左边。
        rail = Ui.col(this);
        GradientDrawable railBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {0xE0FFFFFF, 0x9CFFF9F0});
        railBg.setCornerRadius(Ui.dp(this, Ui.vm(3.6f)));
        railBg.setStroke(Math.max(2, Ui.dp(this, 2f)), Ui.INK_LINE);
        rail.setBackground(Ui.sketch(railBg, this, Ui.vm(3.6f)));
        rail.setElevation(Ui.dp(this, 5));
        Ui.warmShadow(rail);
        rail.setPadding(Ui.dp(this, Ui.vm(1.4f)), Ui.dp(this, Ui.vm(1.9f)),
                Ui.dp(this, Ui.vm(1.4f)), Ui.dp(this, Ui.vm(1.3f)));
        outer.addView(rail, new LinearLayout.LayoutParams(Ui.dp(this, Ui.vm(20.2f)),
                ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout content = Ui.col(this);
        LinearLayout.LayoutParams contentParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
        contentParams.setMargins(Ui.dp(this, Ui.vm(2.4f)), 0, 0, 0);
        outer.addView(content, contentParams);

        headerBox = Ui.row(this);
        content.addView(headerBox, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 62)));

        body = new FrameLayout(this);
        content.addView(body, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // 顶部品牌位：图标 + GrowBuddy 字标 + 中文副标，五个频道都常驻，
        // 换频道也不会消失——电视挂在客厅里，第一眼得看出这是谁家的应用。
        rail.addView(brandBlock());
        rail.addView(Ui.spacer(this, 0, Math.round(Ui.vm(1.2f))));

        // 顶部不留 spacer：第一项跟页面标题齐平，看起来才像一条侧栏
        for (int i = 0; i < CHANNELS.length; i++) {
            final int index = i;
            // 投屏的导航项是横排的「圆角图标 + 文字」，不是上下叠的图标块
            FrameLayout item = new FrameLayout(this);
            LinearLayout inner = Ui.row(this);
            inner.setPadding(Ui.dp(this, Ui.vm(1.2f)), 0, Ui.dp(this, Ui.vm(0.6f)), 0);

            TextView emoji = Ui.text(this, CHANNELS[i][1], Ui.vm(2.35f), Ui.INK, false);
            emoji.setGravity(Gravity.CENTER);
            emoji.setBackground(railIconBg(false));
            inner.addView(emoji, new LinearLayout.LayoutParams(
                    Ui.dp(this, Ui.vm(4.3f)), Ui.dp(this, Ui.vm(4.3f))));

            TextView label = Ui.text(this, CHANNELS[i][2], Ui.vm(1.9f), 0xFF6F5A49, true);
            label.setSingleLine(true);
            label.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            labelParams.setMargins(Ui.dp(this, Ui.vm(1.1f)), 0, 0, 0);
            inner.addView(label, labelParams);

            item.addView(inner, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            // 选中项左侧那根细橙条，投屏用 ::before 画的，这里落成一个 2dp 的 View
            View accentBar = new View(this);
            accentBar.setBackground(Ui.box(Ui.CORAL, Ui.vm(0.5f), this));
            FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                    Math.max(2, Ui.dp(this, Ui.vm(0.45f))), ViewGroup.LayoutParams.MATCH_PARENT);
            barParams.gravity = Gravity.START | Gravity.CENTER_VERTICAL;
            barParams.setMargins(0, Ui.dp(this, Ui.vm(1.8f)), 0, Ui.dp(this, Ui.vm(1.8f)));
            accentBar.setVisibility(View.INVISIBLE);
            item.addView(accentBar, barParams);

            // 固定行高，不按剩余高度平分：平分会让五个项被拉成又长又空的条
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, Ui.vm(7.7f)));
            params.setMargins(0, Ui.dp(this, Ui.vm(0.4f)), 0, Ui.dp(this, Ui.vm(0.4f)));
            item.setFocusable(true);
            item.setFocusableInTouchMode(true);
            Ui.noDefaultHighlight(item);
            item.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    if (index == channelIndex) {
                        refresh(true);
                    } else {
                        switchChannel(index, false);
                    }
                }
            });
            item.setOnFocusChangeListener(new View.OnFocusChangeListener() {
                @Override
                public void onFocusChange(View view, boolean hasFocus) {
                    styleRailItem(view, index, hasFocus);
                }
            });
            rail.addView(item, params);
            if (item.getId() == View.NO_ID) item.setId(View.generateViewId());
            railItems.add(item);
        }

        // 把底栏顶到底部，中间留白不用撑满
        rail.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1f));

        // 深色脚卡：投屏 .rail-foot 那块，放连接状态和版本号，
        // 五个频道都能一眼看到状态，也不用每页各放一份
        LinearLayout foot = Ui.col(this);
        GradientDrawable footBg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[] {0xFF3A2A1F, 0xFF281C14});
        footBg.setCornerRadius(Ui.dp(this, Ui.vm(2.2f)));
        foot.setBackground(footBg);
        foot.setPadding(Ui.dp(this, Ui.vm(1.1f)), Ui.dp(this, Ui.vm(1.2f)),
                Ui.dp(this, Ui.vm(1.1f)), Ui.dp(this, Ui.vm(1.1f)));

        statusView = Ui.text(this, "● 未连接", Ui.vm(1.15f), 0xFFFDBA74, true);
        statusView.setSingleLine(true);
        foot.addView(statusView);

        TextView version = Ui.text(this, "v" + versionName(), Ui.vm(0.95f), 0xFFC9B29B, false);
        version.setSingleLine(true);
        version.setPadding(0, Ui.dp(this, Ui.vm(0.45f)), 0, 0);
        foot.addView(version);

        rail.addView(foot, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);
        refreshRailStyles();
    }

    /** 脚卡里的连接状态：深色底上只用文字色区分，不再套浅色胶囊 */
    private void setStatus(boolean connected, String text) {
        if (statusView == null) return;
        statusView.setText(text);
        statusView.setTextColor(connected ? 0xFF86EFAC : 0xFFFDBA74);
    }

    /** 侧栏图标底盘：圆形贴纸（白底 + 棕描边，选中时换浅橙底 + 橙描边） */
    private GradientDrawable railIconBg(boolean active) {
        GradientDrawable bg = Ui.box(active ? 0xFFFFEDD5 : 0xFFFFFFFF, Ui.vm(1.6f),
                active ? Ui.alpha(Ui.CORAL, 0.6f) : Ui.INK_LINE, 1.8f, this);
        bg.setShape(GradientDrawable.OVAL);
        return bg;
    }

    private void styleRailItem(View view, int index, boolean focused) {
        // 当前频道永远带底色和左侧橙条，别的项只在拿到焦点时浅浅一层：
        // 这样焦点被别的控件拿走也不会看错频道
        boolean active = index == channelIndex;
        FrameLayout item = (FrameLayout) view;
        if (active) {
            // 选中的频道带左橙条；它同时拿到焦点时再补一圈描边，否则用户看不出焦点在哪
            GradientDrawable activeBg = new GradientDrawable(
                    GradientDrawable.Orientation.TL_BR, new int[] {0xFFFFFFFF, 0xFFFFF7ED});
            activeBg.setCornerRadius(Ui.dp(this, Ui.vm(2.4f)));
            if (focused) {
                activeBg.setStroke(Ui.dp(this, 2f), Ui.alpha(Ui.CORAL, 0.7f));
            }
            view.setBackground(activeBg);
            view.setElevation(Ui.dp(this, 3));
        } else if (focused) {
            // 遥控器焦点要一眼可见：实心白底 + 粗一点的橙描边 + 抬一层阴影
            view.setBackground(Ui.box(0xFFFFFFFF, Ui.vm(2.4f), Ui.alpha(Ui.CORAL, 0.72f), 2.2f, this));
            view.setElevation(Ui.dp(this, 3));
        } else {
            view.setBackground(null);
            view.setElevation(0f);
        }

        // 子 0 是内容行，子 1 是左侧橙条
        if (item.getChildCount() > 1) {
            item.getChildAt(1).setVisibility(active ? View.VISIBLE : View.INVISIBLE);
        }
        if (item.getChildCount() > 0 && item.getChildAt(0) instanceof LinearLayout) {
            LinearLayout inner = (LinearLayout) item.getChildAt(0);
            for (int i = 0; i < inner.getChildCount(); i++) {
                View child = inner.getChildAt(i);
                if (!(child instanceof TextView)) continue;
                TextView text = (TextView) child;
                if (i == 0) {
                    // 图标底盘：选中时换成实心浅橙
                    text.setBackground(railIconBg(active));
                } else {
                    text.setTextColor(active ? Ui.INK : (focused ? Ui.CORAL : 0xFF6F5A49));
                    text.setTypeface(Ui.roundedTypeface(this));
                }
            }
        }
    }

    private void refreshRailStyles() {
        for (int i = 0; i < railItems.size(); i++) {
            View item = railItems.get(i);
            boolean focused = item.hasFocus();
            styleRailItem(item, i, focused);
        }
    }

    private void switchChannel(int index, boolean keepFocus) {
        channelIndex = index;
        refreshRailStyles();
        renderHeader(null);
        refresh(true);
        if (!keepFocus) railItems.get(index).requestFocus();
    }

    /** 首页四格快照点选后跳到对应频道（key 与 CHANNELS 第一列同名） */
    private void openChannelByKey(String key) {
        for (int i = 0; i < CHANNELS.length; i++) {
            if (CHANNELS[i][0].equals(key)) {
                // 原来点完会停在旧页面的那张卡上（卡已销毁，焦点回落到底部第一个可聚焦项），
                // 这里把焦点交给新频道的侧栏项，右侧再按一次就能进内容区
                switchChannel(i, false);
                return;
            }
        }
    }

    // ---------------- 头部 ----------------

    private void renderHeader(JSONObject data) {
        // 头部整块重建会丢掉孩子的焦点，先记住，重建完再还回去
        boolean chipWasFocused = headerBox.getChildCount() > 0 && headerBox.findFocus() != null;
        headerBox.removeAllViews();

        // 首页的页头（kicker、问候标题、日期、三枚数字胶囊）由 ScreenBoard 自己画，
        // 这里整块收起，把 1080 的高度全留给看板
        if ("board".equals(CHANNELS[channelIndex][0])) {
            headerBox.setVisibility(View.GONE);
            refreshRailStyles();
            return;
        }
        headerBox.setVisibility(View.VISIBLE);

        String emoji = CHANNELS[channelIndex][1];
        String heading = CHANNELS[channelIndex][2];

        LinearLayout titleBox = Ui.col(this);
        TextView title = Ui.text(this, heading, 20.5f, Ui.INK, true);
        String subtitle = subtitleFor(data);
        TextView sub = Ui.text(this, subtitle, 11.5f, Ui.MUTED, false);
        sub.setPadding(0, Ui.dp(this, 3), 0, 0);
        titleBox.addView(title);
        if (!subtitle.isEmpty()) titleBox.addView(sub);

        headerBox.addView(Ui.channelBadge(this, CHANNELS[channelIndex][0], emoji,
                40f, Ui.CORAL_SOFT, Ui.CORAL),
                new LinearLayout.LayoutParams(Ui.dp(this, 40), Ui.dp(this, 40)));
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleParams.setMargins(Ui.dp(this, 12), 0, 0, 0);
        headerBox.addView(titleBox, titleParams);

        // 孩子切换（学习 / 成长 / 作品展厅）
        if (isChildChannel() && childList.size() > 0) {
            LinearLayout chips = Ui.row(this);
            int shown = Math.min(childList.size(), 3);
            for (int i = 0; i < shown; i++) {
                final int index = i;
                JSONObject child = childList.get(i);
                boolean active = i == childIndex;
                LinearLayout chip = Ui.row(this);
                chip.setPadding(Ui.dp(this, 9), Ui.dp(this, 5), Ui.dp(this, 10), Ui.dp(this, 5));
                chip.addView(Ui.avatar(this, child.optString("avatar", "🙂"), 26f,
                        Ui.colorFor(child.optString("color"))),
                        new LinearLayout.LayoutParams(Ui.dp(this, 26), Ui.dp(this, 26)));
                TextView nameView = Ui.text(this, child.optString("name"), 11.5f,
                        active ? Ui.CORAL : Ui.MUTED, true);
                nameView.setPadding(Ui.dp(this, 5), 0, 0, 0);
                chip.addView(nameView);
                chip.setFocusable(true);
                chip.setFocusableInTouchMode(true);
                Ui.noDefaultHighlight(chip);
                final LinearLayout chipRef = chip;
                chip.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View view) {
                        if (index != childIndex) {
                            childIndex = index;
                            renderHeader(cache.get(cacheKey()));
                            refresh(true);
                        }
                    }
                });
                chip.setOnFocusChangeListener(new View.OnFocusChangeListener() {
                    @Override
                    public void onFocusChange(View view, boolean hasFocus) {
                        boolean selected = index == childIndex;
                        view.setBackground(hasFocus ? Ui.box(Ui.CORAL, 14f, MainActivity.this)
                                : (selected ? Ui.box(Ui.CORAL_SOFT, 14f, MainActivity.this)
                                : Ui.box(0xFFF6EEE3, 14f, MainActivity.this)));
                        for (int c = 0; c < chipRef.getChildCount(); c++) {
                            View item = chipRef.getChildAt(c);
                            if (item instanceof TextView) {
                                ((TextView) item).setTextColor(
                                        hasFocus ? Color.WHITE : (selected ? Ui.CORAL : Ui.MUTED));
                            }
                        }
                    }
                });
                chip.setBackground(active ? Ui.box(Ui.CORAL_SOFT, 14f, this)
                        : Ui.box(0xFFF6EEE3, 14f, this));
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                params.setMargins(0, 0, Ui.dp(this, 6), 0);
                chips.addView(chip, params);
            }
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            chipParams.setMargins(0, 0, Ui.dp(this, 12), 0);
            headerBox.addView(chips, chipParams);

            if (chipWasFocused && childIndex < chips.getChildCount()) {
                final View target = chips.getChildAt(Math.min(childIndex, chips.getChildCount() - 1));
                target.post(new Runnable() {
                    @Override
                    public void run() {
                        target.requestFocus();
                    }
                });
            }
        }

        refreshRailStyles();
    }

    private String greeting() {
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (hour < 6) return "夜深了";
        if (hour < 11) return "早上好";
        if (hour < 13) return "中午好";
        if (hour < 18) return "下午好";
        return "晚上好";
    }

    /**
     * 左边栏顶部的品牌位：应用图标 + GrowBuddy 字标 + 中文副标。
     * 图标直接用 launcher 的那张（白描边的房子+叶子），换图标不用改这里。
     */
    private View brandBlock() {
        LinearLayout box = Ui.row(this);

        int size = Ui.dp(this, Ui.vm(5.2f));
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.mipmap.ic_launcher);
        mark.setScaleType(ImageView.ScaleType.FIT_CENTER);
        mark.setContentDescription("GrowBuddy");
        box.addView(mark, new LinearLayout.LayoutParams(size, size));

        LinearLayout words = Ui.col(this);
        LinearLayout.LayoutParams wordsParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        wordsParams.setMargins(Ui.dp(this, Ui.vm(0.85f)), 0, 0, 0);
        box.addView(words, wordsParams);

        // 字标压到 1.75vmin：侧栏只有 20vmin 宽，再大就会被省略号吃掉
        TextView wordmark = Ui.text(this, "GrowBuddy", Ui.vm(1.75f), Ui.INK, true);
        wordmark.setSingleLine(true);
        wordmark.setEllipsize(TextUtils.TruncateAt.END);
        words.addView(wordmark);

        TextView tagline = Ui.text(this, "宝贝快长大", Ui.vm(1.05f), Ui.MUTED, false);
        tagline.setSingleLine(true);
        tagline.setPadding(0, Ui.dp(this, Ui.vm(0.35f)), 0, 0);
        words.addView(tagline);

        return box;
    }

    private String subtitleFor(JSONObject data) {
        if (data == null) return "正在加载…";
        switch (CHANNELS[channelIndex][0]) {
            case "board": {
                String date = data.optString("dateLabel");
                String weekday = data.optString("weekdayLabel");
                int total = data.optInt("totalChildren");
                StringBuilder sb = new StringBuilder();
                if (!date.isEmpty()) sb.append(date);
                if (!weekday.isEmpty()) sb.append(" ").append(weekday);
                if (total > 0) sb.append(" · 全家 ").append(total).append(" 个孩子");
                return sb.toString();
            }
            case "study":
            case "growth": {
                JSONObject child = data.optJSONObject("child");
                String local = currentChildName();
                if (child == null) return local;
                String stage = child.optString("stageLabel");
                String name = child.optString("name");
                // 数据和当前选中的孩子对不上（刚切换、缓存还没回来）时，先用本地的名字
                if (!name.equals(local) && !local.isEmpty()) return local;
                return name + (stage.isEmpty() ? "" : " · " + stage);
            }
            case "gallery": {
                // 作品接口的 children 顺序和头部 chip 不一定一致，用本地选中的那个孩子
                String name = currentChildName();
                return name.isEmpty() ? "" : name + " 的作品";
            }
            case "epic": {
                int count = data.optJSONArray("items") == null ? 0 : data.optJSONArray("items").length();
                return count > 0 ? count + " 个关卡等家长点亮" : "暂时没有待点亮的关卡";
            }
            default:
                return "";
        }
    }

    private String currentChildName() {
        if (childList.isEmpty()) return "";
        int index = Math.max(0, Math.min(childIndex, childList.size() - 1));
        return childList.get(index).optString("name");
    }

    private boolean isChildChannel() {
        String channel = CHANNELS[channelIndex][0];
        for (String item : CHILD_CHANNELS) {
            if (item.equals(channel)) return true;
        }
        return false;
    }

    // ---------------- 连接与数据 ----------------

    private void handleIntent(Intent intent) {
        String intentServer = intent == null ? null : intent.getStringExtra("server");
        String intentToken = intent == null ? null : intent.getStringExtra("token");

        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (intentServer != null && !intentServer.trim().isEmpty()) {
            sp.edit()
                    .putString(KEY_SERVER, intentServer.trim())
                    .putString(KEY_TOKEN, intentToken == null ? "" : intentToken)
                    .apply();
            server = intentServer.trim();
            token = intentToken == null ? "" : intentToken;
        } else {
            server = sp.getString(KEY_SERVER, null);
            token = sp.getString(KEY_TOKEN, null);
        }
        serverId = sp.getString(KEY_SERVER_ID, null);

        if (server != null && server.endsWith("/")) {
            server = server.substring(0, server.length() - 1);
        }
        if (server == null || server.trim().isEmpty()) {
            showNotice("正在寻找电脑…",
                    "电视正在同一个 Wi-Fi 下自动寻找电脑上的「宝贝快长大」，找到就会自己连上，不用按任何键。\n\n如果一直停在这里：确认电脑上打开了「宝贝快长大」，并且电视和电脑连的是同一个路由器。");
            if (statusView != null) {
                setStatus(false, "未连接电脑");
            }
            return;
        }
        retryCount = 0;
        switchChannel(0, true);
        sendHello();
        startHeartbeat();
        root.post(new Runnable() {
            @Override
            public void run() {
                if (!railItems.get(0).hasFocus()) railItems.get(0).requestFocus();
            }
        });
    }

    private String cacheKey() {
        String channel = CHANNELS[channelIndex][0];
        if (!isChildChannel()) return channel;
        return channel + "|" + childId();
    }

    private String childId() {
        if (childList.isEmpty()) return "";
        int index = Math.max(0, Math.min(childIndex, childList.size() - 1));
        return childList.get(index).optString("id");
    }

    private void refresh(boolean force) {
        final String channel = CHANNELS[channelIndex][0];
        final String childId = isChildChannel() ? childId() : null;
        final String key = channel + (childId == null || childId.isEmpty() ? "" : "|" + childId);
        JSONObject cached = cache.get(key);
        if (cached != null && !force) {
            render(cached);
        } else if (cached == null) {
            showLoading();
        }

        final int seq = ++loadSeq;
        final String base = server;
        final String auth = token == null ? "" : token;
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject result = null;
                String error = null;
                try {
                    String path;
                    switch (channel) {
                        case "board": path = "/tv-link/board"; break;
                        case "study": path = "/tv-link/study"; break;
                        case "growth": path = "/tv-link/growth"; break;
                        case "epic": path = "/tv-link/epic/pending"; break;
                        case "gallery": path = "/tv-link/gallery"; break;
                        default: path = "/tv-link/board"; break;
                    }
                    result = Api.get(base, path, auth, childId);
                } catch (Exception exception) {
                    error = exception.getMessage();
                }
                final JSONObject payload = result;
                final String failure = error;
                handler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (seq != loadSeq) return;
                        retryCount = 0;
                        if (payload != null) {
                            cache.put(key, payload);
                            render(payload);
                            schedulePoll();
                        } else {
                            // 电脑重启后令牌会换，这里立刻判离线，下一轮广播就能自动接上新令牌
                            if (failure != null && failure.contains("未授权")) {
                                linkOk = false;
                                heartbeatFailures = 2;
                            }
                            report("error", "connect", "拉取「" + CHANNELS[channelIndex][2] + "」失败："
                                    + (failure == null ? "未知原因" : failure), "server", base);
                            autoRetry(failure);
                        }
                    }
                });
            }
        }).start();
    }

    private void render(JSONObject data) {
        if (data == null) return;
        body.removeAllViews();
        renderHeader(data);

        JSONArray children = data.optJSONArray("children");
        if (children != null && children.length() > 0) {
            childList.clear();
            for (int i = 0; i < children.length(); i++) {
                JSONObject child = children.optJSONObject(i);
                if (child != null) childList.add(child);
            }
            if (childIndex >= childList.size()) childIndex = 0;
        } else if (data.optJSONObject("child") != null) {
            childList.clear();
            childList.add(data.optJSONObject("child"));
            childIndex = 0;
        }

        View content;
        switch (CHANNELS[channelIndex][0]) {
            case "board":
                content = ScreenBoard.build(this, data, new ScreenBoard.OnModuleClick() {
                    @Override
                    public void onModuleClick(String key) {
                        openChannelByKey(key);
                    }
                });
                break;
            case "study":
                content = ScreenStudy.build(this, data);
                break;
            case "growth":
                content = ScreenGrowth.build(this, data);
                break;
            case "epic":
                ScreenEpic.PinState.requirePin = data.optBoolean("requirePin", true);
                content = ScreenEpic.build(this, data, this);
                break;
            case "gallery":
                content = ScreenGallery.build(this, data, server);
                break;
            default:
                content = ScreenBoard.build(this, data, new ScreenBoard.OnModuleClick() {
                    @Override
                    public void onModuleClick(String key) {
                        openChannelByKey(key);
                    }
                });
                break;
        }
        body.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        linkHeaderToBody();
        linkRailToBody();

        if (statusView != null) {
            setStatus(true, "● 已连接");
        }
    }

    /**
     * 头部孩子胶囊再按「下」时应该进入内容区。系统按几何距离找焦点时会被左侧导航栏截走，
     * 这里显式把「下」指向内容里第一个可聚焦的控件。
     */
    private void linkHeaderToBody() {
        if (!isChildChannel()) return;
        View target = firstFocusable(body);
        if (target == null) return;
        int id = target.getId();
        if (id == View.NO_ID) {
            id = View.generateViewId();
            target.setId(id);
        }
        bindDown(headerBox, id);
    }

    /**
     * 左侧导航按「右」要能进内容区。各频道的第一个可聚焦控件位置差异很大（作品展厅是顶部的小胶囊），
     * 系统按几何距离找焦点经常停在原地，这里直接把「右」钉到内容区的第一个可聚焦控件上，
     * 再从那个控件按「左」回到当前频道，遥控器就不会卡死在导航里。
     */
    private void linkRailToBody() {
        View target = firstFocusable(body);
        if (target == null) return;
        int id = target.getId();
        if (id == View.NO_ID) {
            id = View.generateViewId();
            target.setId(id);
        }
        for (int i = 0; i < railItems.size(); i++) {
            railItems.get(i).setNextFocusRightId(id);
        }
        if (channelIndex < railItems.size()) {
            target.setNextFocusLeftId(railItems.get(channelIndex).getId());
        }
    }

    private static void bindDown(ViewGroup group, int id) {
        for (int i = 0; i < group.getChildCount(); i++) {
            View child = group.getChildAt(i);
            if (child.isFocusable()) child.setNextFocusDownId(id);
            if (child instanceof ViewGroup) bindDown((ViewGroup) child, id);
        }
    }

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

    private void schedulePoll() {
        String key = CHANNELS[channelIndex][0] + "|" + childId();
        if (key.equals(pollKey)) return;
        pollKey = key;
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                pollKey = "";
                if (server != null) refresh(true);
            }
        }, POLL_INTERVAL_MS);
    }

    // ---------------- 心跳与上报 ----------------

    /** 电视端启动/重连后上报一次身份，电脑端「家庭电视大屏」才知道这台电视叫什么、跑哪个版本 */
    private void sendHello() {
        final String base = server;
        final String auth = token == null ? "" : token;
        if (base == null || base.isEmpty()) return;
        final String model = Build.MODEL == null ? "电视" : Build.MODEL;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject body = new JSONObject();
                    body.put("token", auth);
                    body.put("deviceName", model);
                    body.put("model", model);
                    body.put("androidVersion", Build.VERSION.RELEASE == null ? "" : Build.VERSION.RELEASE);
                    body.put("appVersion", versionName());
                    JSONObject result = Api.post(base, "/tv-link/hello", auth, body);
                    final String remoteName = result.optString("tvAppVersionName", "");
                    final int remoteCode = result.optInt("tvAppVersionCode", 0);
                    if (remoteCode > 0) {
                        handler.post(new Runnable() {
                            @Override
                            public void run() {
                                remoteVersionName = remoteName;
                                remoteVersionCode = remoteCode;
                            }
                        });
                    }
                } catch (Exception ignored) {
                    // 电脑端不在线时静默失败，心跳会继续重试
                }
            }
        }).start();
    }

    private void startHeartbeat() {
        if (heartbeatOn) return;
        heartbeatOn = true;
        heartbeatFailures = 0;
        handler.post(heartbeatTask);
    }

    private void stopHeartbeat() {
        heartbeatOn = false;
        handler.removeCallbacks(heartbeatTask);
    }

    private final Runnable heartbeatTask = new Runnable() {
        @Override
        public void run() {
            heartbeat();
        }
    };

    private void heartbeat() {
        if (!heartbeatOn) return;
        final String base = server;
        final String auth = token == null ? "" : token;
        if (base == null || base.isEmpty()) {
            handler.postDelayed(heartbeatTask, HEARTBEAT_MS);
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject result = null;
                String error = null;
                try {
                    result = Api.get(base, "/tv-link/ping", auth, null);
                } catch (Exception exception) {
                    error = exception.getMessage();
                }
                final JSONObject payload = result;
                final String failure = error;
                handler.post(new Runnable() {
                    @Override
                    public void run() {
                        onHeartbeat(payload, failure);
                    }
                });
            }
        }).start();
    }

    /**
     * 心跳结果既更新连接状态，也顺手拿到电脑端内置的电视端版本，
     * 后面「检查更新」直接用它，不用再单独发一次请求。
     */
    private void onHeartbeat(JSONObject payload, String failure) {
        if (!heartbeatOn) return;
        if (payload != null) {
            heartbeatFailures = 0;
            lastPongAt = System.currentTimeMillis();
            remoteVersionName = payload.optString("tvAppVersionName", remoteVersionName);
            remoteVersionCode = payload.optInt("tvAppVersionCode", remoteVersionCode);
            boolean recovered = !linkOk;
            linkOk = true;
            setStatus(true, "● 已连接");
            if (recovered) {
                retryCount = 0;
                refresh(true);
            }
            handler.postDelayed(heartbeatTask, HEARTBEAT_MS);
            return;
        }

        heartbeatFailures++;
        // 令牌失效（电脑重启换了令牌）要立刻认离线，等下一轮广播自动换新的
        if (failure != null && failure.contains("未授权")) {
            linkOk = false;
            heartbeatFailures = 2;
        }
        // 单次失败可能只是路由器抽风，连续两次才算断线，避免状态来回跳
        if (heartbeatFailures >= 2 && linkOk) {
            linkOk = false;
            setStatus(false, "● 连接中断");
        }
        if (heartbeatFailures == 2) {
            // 断线第一次确认时立刻重拉一次数据，抢在用户发现之前自愈
            refresh(true);
        }
        if (heartbeatFailures >= 2 && failure != null && heartbeatFailures == 2) {
            report("warn", "heartbeat", "心跳连续失败：" + failure, "server", base());
        }
        handler.postDelayed(heartbeatTask,
                heartbeatFailures >= 2 ? HEARTBEAT_RETRY_MS : HEARTBEAT_MS);
    }

    // ---------------- 局域网自动发现 ----------------

    private void startDiscovery() {
        if (discovery != null) return;
        discovery = new Discovery(new Discovery.Listener() {
            @Override
            public void onServer(final String serverId, final String name, final String[] urls,
                                 final String ticket, final String path) {
                handler.post(new Runnable() {
                    @Override
                    public void run() {
                        adoptServer(serverId, name, urls, ticket, path);
                    }
                });
            }
        });
        discovery.start();
    }

    /**
     * v2 广播（带 serverId + 一次性票据）的处理：
     * - 正连着同一台电脑而且在线 → 不管，避免每 5 秒重复配对；
     * - 否则拿票据换令牌再连。换完了令牌变了、或断线了，下一轮广播会再换一次，
     *   所以电脑重启、令牌轮换都不需要人工干预。
     */
    private void adoptServer(String discoveredId, String name, String[] urls, String ticket, String path) {
        if (urls == null || urls.length == 0) return;
        if (discoveredId == null || discoveredId.isEmpty()) return;
        if (pairing) return;
        boolean sameServer = discoveredId.equals(serverId);
        if (sameServer && linkOk) return;
        boolean otherServer = !sameServer && !currentServer().isEmpty() && linkOk;
        if (otherServer) return;
        pairThenConnect(discoveredId, name, urls, ticket, path);
    }

    /** 票据换令牌：POST {tv}/pair，成功后就拿返回的令牌连上 */
    private void pairThenConnect(final String discoveredId, final String name, final String[] urls,
                                 final String ticket, final String path) {
        pairing = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                String chosen = "";
                String freshToken = "";
                String freshId = discoveredId;
                for (String url : urls) {
                    final String base = normalizeBase(url);
                    if (base.isEmpty()) continue;
                    try {
                        JSONObject body = new JSONObject();
                        body.put("ticket", ticket);
                        body.put("deviceName", Build.MODEL == null ? "电视" : Build.MODEL);
                        body.put("model", Build.MODEL == null ? "电视" : Build.MODEL);
                        body.put("androidVersion",
                                Build.VERSION.RELEASE == null ? "" : Build.VERSION.RELEASE);
                        body.put("appVersion", versionName());
                        body.put("proto", 2);
                        String root = normalizeBase(path == null || path.isEmpty() ? "/tv-link" : path);
                        JSONObject result = Api.post(base, root + "/pair", body);
                        String issued = result.optString("token", "");
                        if (issued.isEmpty()) continue;
                        chosen = base;
                        freshToken = issued;
                        String id = result.optString("serverId", "");
                        if (!id.isEmpty()) freshId = id;
                        break;
                    } catch (Exception ignored) {
                        // 这条地址电视访问不到，或者票据过期了，换下一条
                    }
                }
                final String target = chosen;
                final String issuedToken = freshToken;
                final String resolvedId = freshId;
                handler.post(new Runnable() {
                    @Override
                    public void run() {
                        pairing = false;
                        if (target.isEmpty() || issuedToken.isEmpty()) {
                            // 票据过期是常态（60 秒），下一轮广播会带新票据，不做提示
                            return;
                        }
                        applyConnection(target, issuedToken, name, resolvedId);
                    }
                });
            }
        }, "tv-pair").start();
    }

    private String currentServer() {
        return server == null ? "" : normalizeBase(server);
    }

    private void applyConnection(String target, String discoveredToken, String name, String discoveredServerId) {
        if (target == null || target.isEmpty()) return;
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        SharedPreferences.Editor editor = sp.edit()
                .putString(KEY_SERVER, target)
                .putString(KEY_TOKEN, discoveredToken);
        if (discoveredServerId != null && !discoveredServerId.isEmpty()) {
            editor.putString(KEY_SERVER_ID, discoveredServerId);
            serverId = discoveredServerId;
        }
        editor.apply();
        server = target;
        token = discoveredToken;
        cache.clear();
        retryCount = 0;
        heartbeatFailures = 0;
        linkOk = false;
        switchChannel(0, true);
        sendHello();
        startHeartbeat();
        toast(name == null || name.isEmpty() ? "已自动连接电脑" : "已自动连接电脑：" + name);
    }

    private String normalizeBase(String url) {
        if (url == null) return "";
        String value = url.trim();
        while (value.endsWith("/")) value = value.substring(0, value.length() - 1);
        return value;
    }

    private String base() {
        return server == null ? "" : server;
    }

    private void autoRetry(String failure) {
        if (retryCount >= MAX_AUTO_RETRY) {
            showError("连不上电脑",
                    (failure == null ? "请确认电脑端正在运行" : failure)
                            + "\n\n请确认电视和电脑连的是同一个 Wi-Fi。按遥控器「确定」重试。");
            return;
        }
        retryCount++;
        showError("正在连接电脑…",
                "第 " + retryCount + " 次自动重试（电视刚开机时网络要十几秒才就绪）。");
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                refresh(true);
            }
        }, RETRY_DELAY_MS);
    }

    private void showLoading() {
        body.removeAllViews();
        TextView loading = Ui.text(this, "正在加载…", 14f, Ui.MUTED, false);
        loading.setGravity(Gravity.CENTER);
        body.addView(loading, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void showNotice(String title, String detail) {
        body.removeAllViews();
        LinearLayout card = Ui.card(this, 24f, 24f);
        LinearLayout center = Ui.col(this);
        center.setGravity(Gravity.CENTER);
        TextView emoji = Ui.text(this, "📺", 40f, Ui.INK, false);
        emoji.setGravity(Gravity.CENTER);
        center.addView(emoji);
        TextView titleView = Ui.text(this, title, 20f, Ui.INK, true);
        titleView.setGravity(Gravity.CENTER);
        titleView.setPadding(0, Ui.dp(this, 12), 0, 0);
        center.addView(titleView);
        TextView detailView = Ui.text(this, detail, 12f, Ui.MUTED, false);
        detailView.setGravity(Gravity.CENTER);
        detailView.setLineSpacing(Ui.dp(this, 4), 1f);
        detailView.setPadding(Ui.dp(this, 60), Ui.dp(this, 10), Ui.dp(this, 60), 0);
        center.addView(detailView);
        card.addView(center, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        body.addView(card, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (statusView != null) setStatus(false, "未连接电脑");
    }

    private void showError(String title, String detail) {
        body.removeAllViews();
        LinearLayout card = Ui.card(this, 24f, 24f);
        LinearLayout center = Ui.col(this);
        center.setGravity(Gravity.CENTER);
        TextView emoji = Ui.text(this, "📡", 36f, Ui.CORAL, false);
        emoji.setGravity(Gravity.CENTER);
        center.addView(emoji);
        TextView titleView = Ui.text(this, title, 18f, Ui.INK, true);
        titleView.setGravity(Gravity.CENTER);
        titleView.setPadding(0, Ui.dp(this, 10), 0, 0);
        center.addView(titleView);
        TextView detailView = Ui.text(this, detail, 12f, Ui.MUTED, false);
        detailView.setGravity(Gravity.CENTER);
        detailView.setPadding(Ui.dp(this, 60), Ui.dp(this, 8), Ui.dp(this, 60), 0);
        center.addView(detailView);

        final TextView retry = Ui.text(this, "按「确定」重试", 12f, Ui.CORAL, true);
        retry.setGravity(Gravity.CENTER);
        retry.setBackground(Ui.box(Ui.CORAL_SOFT, 14f, this));
        retry.setPadding(Ui.dp(this, 18), Ui.dp(this, 8), Ui.dp(this, 18), Ui.dp(this, 8));
        retry.setFocusable(true);
        retry.setFocusableInTouchMode(true);
        // 系统默认的聚焦绿框和这套暖色界面不搭，自己画白底 + 橙描边
        retry.setDefaultFocusHighlightEnabled(false);
        retry.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override
            public void onFocusChange(View view, boolean hasFocus) {
                retry.setBackground(hasFocus
                        ? Ui.box(0xFFFFFFFF, 14f, Ui.CORAL, 2f, MainActivity.this)
                        : Ui.box(Ui.CORAL_SOFT, 14f, MainActivity.this));
                retry.animate().scaleX(hasFocus ? 1.04f : 1f)
                        .scaleY(hasFocus ? 1.04f : 1f).setDuration(120).start();
            }
        });
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                retryCount = 0;
                refresh(true);
            }
        });
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryParams.setMargins(0, Ui.dp(this, 16), 0, 0);
        center.addView(retry, retryParams);

        card.addView(center, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        body.addView(card, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (statusView != null) {
            setStatus(false, "● 未连接");
        }
        retry.requestFocus();
    }

    // ---------------- 遥控器「连接信息」浮层 ----------------

    /**
     * 电视挂在墙上之后，家长看不到任何日志。这个浮层用遥控器 MENU 键呼出，
     * 直接把地址、版本、心跳时间、开机自启记录摊在屏幕上，排障不用再连电脑。
     */
    private void toggleOverlay() {
        if (overlay != null) {
            hideOverlay();
        } else {
            showOverlay();
        }
    }

    private void showOverlay() {
        hideOverlay();
        FrameLayout scrim = new FrameLayout(this);
        scrim.setBackgroundColor(0x99000000);
        scrim.setFocusable(true);
        scrim.setFocusableInTouchMode(true);
        scrim.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                hideOverlay();
            }
        });

        LinearLayout card = Ui.card(this, 24f, 24f);
        card.setFocusable(false);
        card.addView(Ui.text(this, "电视连接", Ui.vm(2.3f), Ui.INK, true));

        String apkVersion = remoteVersionCode > 0
                ? "v" + (remoteVersionName.isEmpty() ? "?" : remoteVersionName) + "（" + remoteVersionCode + "）"
                : "未知（电脑端未响应）";
        addOverlayRow(card, "电脑地址", server == null || server.isEmpty() ? "未连接" : server);
        addOverlayRow(card, "电视端版本", "v" + versionName() + "（" + versionCode() + "）");
        addOverlayRow(card, "设备型号", Build.MODEL == null ? "电视" : Build.MODEL);
        addOverlayRow(card, "电脑端版本", apkVersion);
        addOverlayRow(card, "最近心跳", lastPongText());
        addOverlayRow(card, "开机自启", bootText());
        addOverlayRow(card, "看板守护", TvGuardService.statusText(this));
        addOverlayRow(card, "最近拉起", TvGuardService.lastLaunchText(this));

        boolean outdated = remoteVersionCode > versionCode();
        if (outdated) {
            TextView hint = Ui.text(this,
                    "电脑端已有新版本，请在电脑上打开「家长中心 → 设置 → 智能家居 → 家庭电视大屏」点「连接电视」升级。",
                    Ui.vm(1.35f), Ui.CORAL, true);
            hint.setLineSpacing(Ui.dp(this, 3), 1f);
            hint.setPadding(0, Ui.dp(this, 12), 0, 0);
            card.addView(hint);
        }

        LinearLayout buttons = Ui.row(this);
        buttons.setPadding(0, Ui.dp(this, 16), 0, 0);
        View reconnect = overlayButton("重新连接", new Runnable() {
            @Override
            public void run() {
                hideOverlay();
                retryCount = 0;
                heartbeatFailures = 0;
                refresh(true);
            }
        });
        View close = overlayButton("关闭", new Runnable() {
            @Override
            public void run() {
                hideOverlay();
            }
        });
        LinearLayout.LayoutParams firstParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        firstParams.setMargins(0, 0, Ui.dp(this, 10), 0);
        buttons.addView(reconnect, firstParams);
        buttons.addView(close, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(buttons);

        FrameLayout.LayoutParams cardParams = new FrameLayout.LayoutParams(
                Ui.dp(this, Ui.vm(62f)), ViewGroup.LayoutParams.WRAP_CONTENT);
        cardParams.gravity = Gravity.CENTER;
        scrim.addView(card, cardParams);
        root.addView(scrim, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        overlay = scrim;
        reconnect.requestFocus();
    }

    private void hideOverlay() {
        if (overlay == null) return;
        root.removeView(overlay);
        overlay = null;
        if (!railItems.isEmpty() && channelIndex < railItems.size()) {
            railItems.get(channelIndex).requestFocus();
        }
    }

    private void addOverlayRow(LinearLayout card, String label, String value) {
        LinearLayout row = Ui.row(this);
        row.setPadding(0, Ui.dp(this, 7), 0, 0);
        TextView name = Ui.text(this, label, Ui.vm(1.5f), Ui.MUTED, false);
        TextView detail = Ui.text(this, value, Ui.vm(1.5f), Ui.INK_SOFT, true);
        detail.setSingleLine(false);
        LinearLayout.LayoutParams detailParams = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        detailParams.setMargins(Ui.dp(this, 14), 0, 0, 0);
        row.addView(name, new LinearLayout.LayoutParams(
                Ui.dp(this, Ui.vm(11f)), ViewGroup.LayoutParams.WRAP_CONTENT));
        row.addView(detail, detailParams);
        card.addView(row);
    }

    private View overlayButton(String label, final Runnable action) {
        TextView button = Ui.text(this, label, Ui.vm(1.5f), Ui.CORAL, true);
        button.setGravity(Gravity.CENTER);
        button.setPadding(Ui.dp(this, 22), Ui.dp(this, 9), Ui.dp(this, 22), Ui.dp(this, 9));
        button.setBackground(Ui.box(Ui.CORAL_SOFT, 16f, this));
        button.setFocusable(true);
        button.setFocusableInTouchMode(true);
        Ui.noDefaultHighlight(button);
        button.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                action.run();
            }
        });
        button.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override
            public void onFocusChange(View view, boolean hasFocus) {
                view.setBackground(hasFocus ? Ui.box(Ui.CORAL, 16f, MainActivity.this)
                        : Ui.box(Ui.CORAL_SOFT, 16f, MainActivity.this));
                ((TextView) view).setTextColor(hasFocus ? Color.WHITE : Ui.CORAL);
            }
        });
        return button;
    }

    private String lastPongText() {
        if (lastPongAt <= 0) return "还没连上";
        SimpleDateFormat format = new SimpleDateFormat("HH:mm:ss", Locale.getDefault());
        return format.format(new Date(lastPongAt)) + (linkOk ? "（在线）" : "（已断开）");
    }

    /** 开机自启到底有没有被系统广播触发，只有电视自己知道，所以记在本地并展示出来 */
    private String bootText() {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        long at = sp.getLong("lastBootAt", 0L);
        String action = sp.getString("lastBootAction", "");
        String source = sp.getString("boardShownSource", "");
        long seconds = sp.getLong("bootShownSeconds", -1L);
        if (at <= 0) {
            if ("guard".equals(source)) return "本次没收到开机广播，是守护拉起来的";
            if ("manual".equals(source)) return "本次没收到开机广播（手动打开）";
            return "本次开机没收到广播";
        }
        SimpleDateFormat format = new SimpleDateFormat("MM-dd HH:mm:ss", Locale.getDefault());
        StringBuilder text = new StringBuilder(format.format(new Date(at)));
        if (!action.isEmpty()) text.append(" · ").append(shortAction(action));
        if (seconds >= 0) {
            text.append(" · 看板 ").append(seconds).append(" 秒后接管");
        } else if (!"boot".equals(source)) {
            text.append(" · 看板还没接管");
        }
        return text.toString();
    }

    private String shortAction(String action) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) return "标准开机";
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) return "升级后";
        if (action.contains("QUICKBOOT_POWERON")) return "快速开机";
        if (action.startsWith("com.tcl")) return "TCL 开机";
        if (action.startsWith("com.hisense")) return "海信开机";
        return action;
    }

    private int versionCode() {
        try {
            return (int) getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception error) {
            return 0;
        }
    }

    // ---------------- Host（给亲子点亮用） ----------------

    @Override
    public String server() {
        return server;
    }

    @Override
    public String token() {
        return token;
    }

    @Override
    public void reload() {
        cache.remove(cacheKey());
        refresh(true);
    }

    @Override
    public void toast(String message) {
        if (message == null || message.isEmpty()) return;
        android.widget.Toast.makeText(this, message, android.widget.Toast.LENGTH_SHORT).show();
    }

    // ---------------- 按键 ----------------

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        // 数字键 1–5 直达频道，遥控器上更快
        if (keyCode >= KeyEvent.KEYCODE_1 && keyCode <= KeyEvent.KEYCODE_5) {
            int index = keyCode - KeyEvent.KEYCODE_1;
            if (index < CHANNELS.length) {
                switchChannel(index, false);
                return true;
            }
        }
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            toggleOverlay();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onBackPressed() {
        if (overlay != null) {
            hideOverlay();
            return;
        }
        if (!railItems.get(channelIndex).hasFocus()) {
            railItems.get(channelIndex).requestFocus();
            return;
        }
        // 走到这里是真的要退出看板：先让守护别把画面拉回来，否则家长永远退不出去
        TvGuardService.setGuardPaused(this, true);
        super.onBackPressed();
    }

    // ---------------- 日志回传 ----------------

    /** 电视端的异常回传给电脑端，落到 logs/clients-日期.log；失败就丢弃，绝不影响看板 */
    private void report(final String level, final String topic, final String message,
                        final String... extraPairs) {
        final String base = server;
        final String auth = token == null ? "" : token;
        if (base == null || base.isEmpty()) return;
        if (!takeReportBudget()) return;
        final String device = android.os.Build.MODEL == null ? "电视" : android.os.Build.MODEL;
        final String version = versionName();
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection connection = null;
                try {
                    JSONObject extra = new JSONObject();
                    for (int i = 0; i + 1 < extraPairs.length; i += 2) {
                        extra.put(extraPairs[i], extraPairs[i + 1] == null ? "" : extraPairs[i + 1]);
                    }
                    JSONObject entry = new JSONObject();
                    entry.put("at", isoTimestamp());
                    entry.put("level", level);
                    entry.put("topic", topic);
                    entry.put("message", message);
                    entry.put("extra", extra);
                    JSONArray entries = new JSONArray();
                    entries.put(entry);
                    JSONObject body = new JSONObject();
                    body.put("source", "tv-app");
                    body.put("deviceName", device);
                    body.put("appVersion", version);
                    body.put("platform", "android-tv");
                    body.put("token", auth);
                    body.put("entries", entries);

                    byte[] payload = body.toString().getBytes("UTF-8");
                    connection = (HttpURLConnection) new URL(base + "/tv-link/log").openConnection();
                    connection.setRequestMethod("POST");
                    connection.setConnectTimeout(4000);
                    connection.setReadTimeout(4000);
                    connection.setDoOutput(true);
                    connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    connection.setFixedLengthStreamingMode(payload.length);
                    OutputStream out = connection.getOutputStream();
                    out.write(payload);
                    out.close();
                    connection.getResponseCode();
                } catch (Exception ignored) {
                    // 电脑端不可达就静默丢弃
                } finally {
                    if (connection != null) connection.disconnect();
                }
            }
        }).start();
    }

    private boolean takeReportBudget() {
        long now = System.currentTimeMillis();
        synchronized (MainActivity.class) {
            if (now - reportWindowStart > 60_000L) {
                reportWindowStart = now;
                reportWindow = 0;
            }
            if (reportWindow >= 20) return false;
            reportWindow++;
            return true;
        }
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception error) {
            return "";
        }
    }

    private String isoTimestamp() {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date());
    }

    @Override
    protected void onDestroy() {
        stopHeartbeat();
        if (discovery != null) {
            discovery.stop();
            discovery = null;
        }
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
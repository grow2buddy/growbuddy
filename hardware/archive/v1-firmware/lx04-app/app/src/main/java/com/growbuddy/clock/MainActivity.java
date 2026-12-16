package com.growbuddy.clock;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Random;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 作业钟 · 小爱触屏音箱（LX04）版
 *
 * 交互：整屏任意处单击 = 开始/暂停；按住 1.5 秒 = 结束并落库。
 * 这样孩子不用「瞄准按钮」，手往屏幕上一拍就开始了。
 *
 * 协议与 ESP32 那台完全一致：
 *   UDP 8788 发现+配对 -> GET /state -> POST /event
 * 安卓本身有准确的系统时间，所以不需要 SNTP 校时。
 */
public class MainActivity extends Activity {

    private static final int IDLE = 0, RUNNING = 1, PAUSED = 2, RESULT = 3;
    private static final long LONG_PRESS_MS = 1500;
    private static final long MIN_SEG_MS = 60000;      // 单段少于 1 分钟不计
    private static final long RESULT_HOLD_MS = 3000;
    private static final int DISCO_PORT = 8788;
    private static final int BRIDGE_PORT = 8787;

    private SharedPreferences sp;
    // 发现循环会一直阻塞到配对成功，所以给它单独的线程，别把上报任务堵住
    private ExecutorService pool = Executors.newFixedThreadPool(3);
    private Handler ui = new Handler(Looper.getMainLooper());

    private TextView tvTop, tvTime, tvSub;

    private int mode = IDLE;
    private long accMs = 0;          // 本段已累计（不含暂停）
    private long segStartEl = 0;     // SystemClock.elapsedRealtime()
    private long segEpoch0 = 0;      // 开始时的墙钟，用于 note
    private long resultAt = 0;
    private String hint = "";

    private String actId = "homework";
    private String actName = "做作业";

    private int done = 0, total = 0, todayMin = 0, localAdded = 0;
    private boolean synced = false;
    private String pairCode = "";
    private long codeBorn = 0;
    private long lastPollMs = 0;
    private String serverIp = "", token = "", child = "";
    private int serverPort = BRIDGE_PORT;

    // ---------------- 生命周期 ----------------

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        sp = getSharedPreferences("gb", MODE_PRIVATE);
        token = sp.getString("token", "");
        serverIp = sp.getString("ip", "");
        serverPort = sp.getInt("port", BRIDGE_PORT);
        child = sp.getString("child", "");

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);

        buildUi();

        if (token.isEmpty()) {
            newCode();
            tvTime.setText(pairCode);
            pool.execute(this::discoverLoop);
        } else {
            pool.execute(this::pollState);
        }

        ui.postDelayed(tick, 200);
        ui.postDelayed(this::nightBrightness, 1000);
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        pool.execute(this::flushQueue);
    }

    // ---------------- 界面 ----------------

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0E1116"));
        root.setGravity(Gravity.CENTER_HORIZONTAL);

        tvTop = new TextView(this);
        tvTop.setTextColor(Color.parseColor("#8B94A3"));
        tvTop.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        tvTop.setPadding(dp(20), dp(16), dp(20), 0);

        tvTime = new TextView(this);
        tvTime.setTextColor(Color.parseColor("#F2F5F9"));
        tvTime.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL));
        // 屏是 800×480 横向，数字要占满高度才有「抬头就看见」的效果
        tvTime.setTextSize(TypedValue.COMPLEX_UNIT_SP, 88);
        tvTime.setGravity(Gravity.CENTER);

        tvSub = new TextView(this);
        tvSub.setTextColor(Color.parseColor("#6C7686"));
        tvSub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        tvSub.setGravity(Gravity.CENTER);
        tvSub.setPadding(0, dp(8), 0, 0);

        LinearLayout.LayoutParams lpTime =
                new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(tvTop, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(tvTime, lpTime);
        root.addView(tvSub, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        // 整屏手势：单击切状态，按住 1.5 秒结束
        root.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    pressAt = SystemClock.elapsedRealtime();
                    longPressed = false;
                    ui.postDelayed(longPressCheck, LONG_PRESS_MS);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    ui.removeCallbacks(longPressCheck);
                    if (!longPressed) onTap();
                    pressAt = 0;
                    return true;
            }
            return false;
        });

        setContentView(root);
    }

    private long pressAt = 0;
    private boolean longPressed = false;

    private final Runnable longPressCheck = new Runnable() {
        @Override
        public void run() {
            if (pressAt > 0 && SystemClock.elapsedRealtime() - pressAt >= LONG_PRESS_MS) {
                longPressed = true;
                if (mode == RUNNING || mode == PAUSED) finishSeg();
            }
        }
    };

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            render();
            ui.postDelayed(this, 200);
        }
    };

    private void render() {
        long seg = elapsedMs();
        if (mode == IDLE) {
            tvTime.setText("");
            tvSub.setText(hint.isEmpty() ? "点一下屏幕 开始" : hint);
            tvTop.setText(synced ? "今天 " + done + "/" + total : "还没连上电脑");
        } else if (mode == RESULT) {
            tvTime.setTextColor(Color.parseColor("#F2F5F9"));
            tvTime.setText(String.valueOf((seg + 30000) / 60000) + " 分");
            tvSub.setText(hint.isEmpty() ? "记下了" : hint);
        } else {
            long s = seg / 1000;
            tvTime.setText(String.format(Locale.US, "%02d:%02d", s / 60, s % 60));
            tvTime.setTextColor(mode == PAUSED
                    ? Color.parseColor("#5A6270") : Color.parseColor("#F2F5F9"));
            tvSub.setText(mode == RUNNING ? "再点一下暂停 · 按住结束" : "已暂停 · 点一下继续");
            tvTop.setText(synced
                    ? "今天 " + done + "/" + total + " · 累计 " + (todayMin + localAdded) + " 分"
                    : "还没连上电脑");
        }
    }

    private long elapsedMs() {
        if (mode == RUNNING) return accMs + (SystemClock.elapsedRealtime() - segStartEl);
        return accMs;
    }

    // ---------------- 动作 ----------------

    private void onTap() {
        if (token.isEmpty()) {
            // 未配对时点屏幕 = 重新广播一次
            pool.execute(this::discoverOnce);
            return;
        }
        switch (mode) {
            case IDLE:
                mode = RUNNING;
                accMs = 0;
                segStartEl = SystemClock.elapsedRealtime();
                segEpoch0 = System.currentTimeMillis();
                hint = "";
                break;
            case RUNNING:
                accMs += SystemClock.elapsedRealtime() - segStartEl;
                mode = PAUSED;
                break;
            case PAUSED:
                segStartEl = SystemClock.elapsedRealtime();
                mode = RUNNING;
                break;
            case RESULT:
                mode = IDLE;
                accMs = 0;
                hint = "";
                break;
        }
    }

    private void finishSeg() {
        long totalms = elapsedMs();
        mode = RESULT;
        resultAt = SystemClock.elapsedRealtime();
        accMs = totalms;

        if (totalms < MIN_SEG_MS) {
            hint = "太短了，这次不算";
            return;
        }
        int minutes = (int) Math.round(totalms / 60000.0);
        final long startEpoch = segEpoch0;
        final int m = minutes;
        pool.execute(() -> {
            boolean ok = postCheckin(m, startEpoch, "");
            if (ok) {
                localAdded += m;
                ui.post(() -> hint = "");
            } else {
                enqueue(m, startEpoch);
                ui.post(() -> hint = "先记下，回头补传");
            }
        });
    }

    private void newCode() {
        pairCode = String.format(Locale.US, "%06d", new Random().nextInt(1000000));
        codeBorn = SystemClock.elapsedRealtime();
    }

    // ---------------- 发现与配对 ----------------

    private void discoverLoop() {
        while (token.isEmpty()) {
            discoverOnce();
            try {
                Thread.sleep(2500);
            } catch (InterruptedException ignored) {
                return;
            }
        }
    }

    private void discoverOnce() {
        try (DatagramSocket sock = new DatagramSocket()) {
            sock.setBroadcast(true);
            String msg = "{\"gb\":\"hello\",\"code\":\"" + pairCode
                    + "\",\"dev\":\"" + android.os.Build.MODEL.replace("\"", "") + "\",\"fw\":2}";
            byte[] out = msg.getBytes("UTF-8");
            sock.send(new DatagramPacket(out, out.length,
                    InetAddress.getByName("255.255.255.255"), DISCO_PORT));

            sock.setSoTimeout(1500);
            byte[] buf = new byte[256];
            DatagramPacket rp = new DatagramPacket(buf, buf.length);
            sock.receive(rp);
            String reply = new String(buf, 0, rp.getLength(), "UTF-8");
            JSONObject o = new JSONObject(reply);
            if (!"bridge".equals(o.optString("gb"))) return;
            String tk = o.optString("token", "");
            if (tk.isEmpty()) return;                      // 家长还没点「允许」

            token = tk;
            serverIp = rp.getAddress().getHostAddress();
            serverPort = o.optInt("port", BRIDGE_PORT);
            child = o.optString("child", "");
            sp.edit().putString("token", token).putString("ip", serverIp)
                    .putInt("port", serverPort).putString("child", child).apply();
            ui.post(() -> {
                hint = "已连上电脑";
                if (mode == IDLE) tvTime.setText("");
            });
            pool.execute(this::pollState);
        } catch (Exception ignored) {
            // 没收到就下一轮
        }
    }

    // ---------------- 网络 ----------------

    private void pollState() {
        if (token.isEmpty()) return;
        try {
            String urlStr = "http://" + serverIp + ":" + serverPort + "/state";
            if (!child.isEmpty()) urlStr += "?child=" + URLEncoder.encode(child, "UTF-8");
            HttpURLConnection c = (HttpURLConnection) new URL(urlStr).openConnection();
            c.setRequestProperty("X-Device-Token", token);
            c.setConnectTimeout(4000);
            c.setReadTimeout(6000);
            if (c.getResponseCode() == 200) {
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(
                        new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    String line;
                    while ((line = r.readLine()) != null) sb.append(line);
                }
                JSONObject o = new JSONObject(sb.toString());
                final int d = o.optInt("done"), t = o.optInt("total");
                final int mins = o.optInt("minutes");
                ui.post(() -> {
                    done = d; total = t; todayMin = mins; synced = true; localAdded = 0;
                });
            }
            c.disconnect();
        } catch (Exception e) {
            ui.post(() -> synced = false);
        }
        lastPollMs = SystemClock.elapsedRealtime();
    }

    private boolean postCheckin(int minutes, long startEpoch, String extraNote) {
        if (token.isEmpty()) return false;
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss+08:00", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("GMT+8"));
            String at = f.format(new Date());

            String note = extraNote;
            if (note.isEmpty() && startEpoch > 0) {
                note = "段 " + f.format(new Date(startEpoch)).substring(11, 16);
            }

            JSONObject payload = new JSONObject();
            payload.put("uid", actId);
            payload.put("activityId", actId);
            payload.put("minutes", minutes);
            if (!note.isEmpty()) payload.put("note", note);

            JSONObject body = new JSONObject();
            body.put("id", "evt-lx04-" + System.currentTimeMillis());
            body.put("type", "checkin");
            body.put("at", at);
            body.put("payload", payload);

            HttpURLConnection c = (HttpURLConnection) new URL(
                    "http://" + serverIp + ":" + serverPort + "/event").openConnection();
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setConnectTimeout(5000);
            c.setReadTimeout(8000);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("X-Device-Token", token);
            try (OutputStream os = c.getOutputStream()) {
                os.write(body.toString().getBytes("UTF-8"));
            }
            int code = c.getResponseCode();
            String resp = "";
            if (code == 200) {
                try (BufferedReader r = new BufferedReader(
                        new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    resp = r.readLine();
                }
            }
            c.disconnect();
            return code == 200 && resp != null && resp.contains("\"ok\":true");
        } catch (Exception e) {
            return false;
        }
    }

    // ---------------- 离线队列 ----------------

    private void enqueue(int minutes, long startEpoch) {
        try {
            JSONArray arr = new JSONArray(sp.getString("queue", "[]"));
            JSONObject o = new JSONObject();
            o.put("m", minutes);
            o.put("s", startEpoch);
            o.put("a", actId);
            arr.put(o);
            sp.edit().putString("queue", arr.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void flushQueue() {
        try {
            JSONArray arr = new JSONArray(sp.getString("queue", "[]"));
            JSONArray left = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                actId = o.optString("a", "homework");
                if (!postCheckin(o.optInt("m"), o.optLong("s"), "补传")) left.put(o);
                if (left.length() > 0) break;              // 失败就停，别越积越乱
            }
            actId = "homework";
            sp.edit().putString("queue", left.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    // ---------------- 杂项 ----------------

    private void nightBrightness() {
        int hour = Integer.parseInt(
                new SimpleDateFormat("H", Locale.US).format(new Date()));
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = (hour >= 20 || hour < 7) ? 0.22f : 0.75f;
        getWindow().setAttributes(lp);
        ui.postDelayed(this::nightBrightness, 120_000);
    }

    private int dp(float v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }
}

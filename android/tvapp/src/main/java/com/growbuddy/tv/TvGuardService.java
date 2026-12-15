package com.growbuddy.tv;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

/**
 * 看板守护。
 *
 * 电视挂在墙上，没人看得见它什么时候被系统清掉、被孩子按 HOME 切走。
 * 这一层只做三件事：
 * 1. 一个常驻前台服务，让进程不容易被当成「空闲进程」回收；
 * 2. 一条 15 分钟的持久任务（JobScheduler）+ 一条 15 分钟闹钟，被杀后由系统重新排程；
 * 3. 发现看板不在前台超过 25 秒，就把 MainActivity 拉回来（用闹钟的 PendingIntent，
 *    绕开 Android 10+ 「后台不许直接启动 Activity」的限制）。
 *
 * 有两条边界必须留口子，否则家长自己都退不出去：
 * - 家长在看板首页按返回键退出 → guardPaused，守护不再拉回，直到手动打开或下次开机；
 * - 连续 3 次拉起都在 5 分钟内 → 熔断 30 分钟，避免「拉起-崩溃-再拉起」把电视闪成花屏。
 */
public class TvGuardService extends Service {

    static final String CHANNEL_ID = "tv-guard";
    static final int NOTIFICATION_ID = 7301;
    static final int JOB_ID = 7302;
    static final int ALARM_ID = 7303;
    private static final int LAUNCH_REQUEST = 7304;
    private static final int SERVICE_REQUEST = 7305;

    /** 看板是否在前台：MainActivity 的 onResume / onPause 改，同进程直接读 */
    static volatile boolean boardForeground;
    private static volatile long lastBoardAt = SystemClock.elapsedRealtime();
    private static volatile boolean running;

    /** 离开多久才算「被切走了」，太短会在切频道时误拉 */
    private static final long IDLE_BEFORE_LAUNCH_MS = 25_000L;
    /** 两次拉起至少隔一分钟，别和用户抢遥控器 */
    private static final long LAUNCH_COOLDOWN_MS = 60_000L;
    private static final long BREAKER_WINDOW_MS = 5 * 60_000L;
    private static final long BREAKER_COOLDOWN_MS = 30 * 60_000L;
    private static final long TICK_MS = 20_000L;

    private Handler handler;
    private long lastLaunchAt;
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            try {
                checkBoard();
            } catch (Exception error) {
                android.util.Log.w("GrowBuddy", "guard tick failed", error);
            }
            if (handler != null) handler.postDelayed(this, TICK_MS);
        }
    };

    // ---------------- 生命周期 ----------------

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        handler = new Handler(Looper.getMainLooper());
        createChannel();
        startForegroundSafely();
        scheduleJob(this);
        scheduleAlarm(this);
        handler.postDelayed(tick, 3_000L);
        android.util.Log.i("GrowBuddy", "guard service created");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundSafely();
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // 从最近任务里被划掉：2 秒后自己回来
        scheduleServiceRestart(this, 2_000L);
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        if (handler != null) {
            handler.removeCallbacksAndMessages(null);
            handler = null;
        }
        // 被系统回收时留一条闹钟，过 5 秒再喊自己一次
        scheduleServiceRestart(this, 5_000L);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // ---------------- 对外入口 ----------------

    static boolean isRunning() {
        return running;
    }

    /** 拉起守护；Android 12+ 后台起前台服务可能被拒，失败就排个闹钟再试 */
    static void ensure(Context context, String via) {
        if (context == null) return;
        Intent intent = new Intent(context, TvGuardService.class).putExtra("via", via);
        try {
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent);
            else context.startService(intent);
        } catch (Exception error) {
            try {
                context.startService(intent);
            } catch (Exception ignored) {
                scheduleServiceRestart(context, 5_000L);
            }
        }
    }

    /** MainActivity 在 onResume / onPause 里调用；真正到前台才算一次成功展示 */
    static void noteBoardForeground(Context context, boolean foreground) {
        boardForeground = foreground;
        if (!foreground) return;
        lastBoardAt = SystemClock.elapsedRealtime();
        if (context == null) return;
        // 看板真的回到前台 = 这一轮拉起是成功的：清掉熔断计数，
        // 这样「开机三次阶梯」「偶尔被切走一次」都不会误触发 30 分钟冷却
        context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .edit().putLong("guardCooldownUntil", 0L).putString("guardLaunchHistory", "").apply();
    }

    /** 看板创建了（还没确定能活过几秒）：只记来源，不动熔断计数 */
    static void noteBoardShown(Context context, String source) {
        if (context == null) return;
        SharedPreferences sp = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = sp.edit()
                .putString("boardShownSource", source == null ? "" : source)
                .putLong("boardShownAt", System.currentTimeMillis());
        long bootAt = sp.getLong("lastBootAt", 0L);
        if ("boot".equals(source) && bootAt > 0) {
            long seconds = Math.max(0L, (System.currentTimeMillis() - bootAt) / 1000L);
            editor.putLong("bootShownSeconds", seconds);
        }
        editor.apply();
        boardForeground = true;
        lastBoardAt = SystemClock.elapsedRealtime();
        ensure(context, "board");
    }

    /** 家长按返回键退出：停止拉回，直到手动打开或下次开机 */
    static void setGuardPaused(Context context, boolean paused) {
        if (context == null) return;
        context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean("guardPaused", paused).apply();
        if (!paused) ensure(context, "resume-guard");
    }

    static boolean guardPaused(Context context) {
        return context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getBoolean("guardPaused", false);
    }

    /** 电视端浮层里展示的守护状态 */
    static String statusText(Context context) {
        if (context == null) return "未启动";
        if (guardPaused(context)) return "已暂停（按返回退出过）";
        if (!isRunning()) return "未在运行";
        long cooldown = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getLong("guardCooldownUntil", 0L);
        if (cooldown > System.currentTimeMillis()) return "熔断中（看板反复崩溃，30 分钟后重试）";
        return "守护中";
    }

    static String lastLaunchText(Context context) {
        long at = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getLong("lastGuardLaunchAt", 0L);
        if (at <= 0) return "还没拉过";
        return new java.text.SimpleDateFormat("MM-dd HH:mm:ss", java.util.Locale.getDefault())
                .format(new java.util.Date(at));
    }

    // ---------------- 判活与拉回 ----------------

    private void checkBoard() {
        if (!running) return;
        Context context = getApplicationContext();
        SharedPreferences sp = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        if (sp.getBoolean("guardPaused", false)) return;
        if (boardForeground) return;
        if (!screenOn()) return;  // 遥控器关机/息屏时不拉，别半夜把电视点亮
        long now = SystemClock.elapsedRealtime();
        if (now - lastBoardAt < IDLE_BEFORE_LAUNCH_MS) return;
        maybeLaunch(context, sp, now);
    }

    private boolean screenOn() {
        try {
            PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
            return manager == null || manager.isInteractive();
        } catch (Exception error) {
            return true;
        }
    }

    private void maybeLaunch(Context context, SharedPreferences sp, long now) {
        String server = sp.getString(MainActivity.KEY_SERVER, null);
        if (server == null || server.trim().isEmpty()) return;  // 没配过电脑的电视不要弹「未连接」
        if (now - lastLaunchAt < LAUNCH_COOLDOWN_MS) return;

        long cooldownUntil = sp.getLong("guardCooldownUntil", 0L);
        if (cooldownUntil > System.currentTimeMillis()) return;

        if (breakerTripped(sp)) return;

        lastLaunchAt = now;
        sp.edit()
                .putLong("lastGuardLaunchAt", System.currentTimeMillis())
                .putString("guardLaunchHistory", nextHistory(sp))
                .apply();

        launchBoard(context);
    }

    /** 5 分钟内已经拉起 3 次：多半是 Activity 一起来就崩，停 30 分钟别再闪屏 */
    private boolean breakerTripped(SharedPreferences sp) {
        int attempts = sp.getString("guardLaunchHistory", "").split(",").length;
        if (attempts < 3) return false;
        sp.edit().putLong("guardCooldownUntil", System.currentTimeMillis() + BREAKER_COOLDOWN_MS)
                .putString("guardLaunchHistory", "").apply();
        android.util.Log.w("GrowBuddy", "guard breaker tripped, cooling down");
        return true;
    }

    private String nextHistory(SharedPreferences sp) {
        long now = System.currentTimeMillis();
        StringBuilder builder = new StringBuilder();
        for (String piece : sp.getString("guardLaunchHistory", "").split(",")) {
            if (piece.isEmpty()) continue;
            try {
                long at = Long.parseLong(piece);
                if (now - at <= BREAKER_WINDOW_MS) {
                    if (builder.length() > 0) builder.append(',');
                    builder.append(at);
                }
            } catch (NumberFormatException ignored) {
                // 旧数据坏了就丢掉
            }
        }
        if (builder.length() > 0) builder.append(',');
        builder.append(now);
        return builder.toString();
    }

    private void launchBoard(Context context) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        launch.putExtra("guard", true);
        android.util.Log.i("GrowBuddy", "guard launching board");

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = PendingIntent.getActivity(context, LAUNCH_REQUEST, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                        SystemClock.elapsedRealtime() + 1_200L, pi);
                return;
            } catch (Exception error) {
                try {
                    am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                            SystemClock.elapsedRealtime() + 1_200L, pi);
                    return;
                } catch (Exception ignored) {
                    // 落到直接启动
                }
            }
        }
        try {
            context.startActivity(launch);
        } catch (Exception error) {
            android.util.Log.w("GrowBuddy", "cannot launch board", error);
        }
    }

    // ---------------- 常驻手段 ----------------

    private void startForegroundSafely() {
        try {
            Notification notification = buildNotification();
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception error) {
            // Android 14 上类型/权限不满足会抛，退化成普通服务，靠 JobScheduler 和闹钟兜底
            android.util.Log.w("GrowBuddy", "startForeground refused", error);
        }
    }

    private Notification buildNotification() {
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return builder
                .setContentTitle("宝贝快长大 · 看板守护中")
                .setContentText("看板被切走会自动拉回来")
                .setSmallIcon(android.R.drawable.stat_notify_sync)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "看板守护",
                NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("电视看板常驻与自动拉回");
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    static void scheduleJob(Context context) {
        try {
            JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler == null) return;
            for (JobInfo job : scheduler.getAllPendingJobs()) {
                if (job.getId() == JOB_ID) return;
            }
            JobInfo info = new JobInfo.Builder(JOB_ID, new ComponentName(context, TvGuardJobService.class))
                    .setPeriodic(15 * 60_000L)
                    .setPersisted(true)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_NONE)
                    .build();
            scheduler.schedule(info);
        } catch (Exception error) {
            android.util.Log.w("GrowBuddy", "cannot schedule guard job", error);
        }
    }

    /**
     * 第二条兜底：部分国产固件会掐掉 JobScheduler，但放行 AlarmManager 唤醒。
     * 不精确闹钟不需要任何权限，15 分钟一次。
     */
    static void scheduleAlarm(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, TvGuardService.class).putExtra("via", "alarm");
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = Build.VERSION.SDK_INT >= 26
                    ? PendingIntent.getForegroundService(context, ALARM_ID, intent, flags)
                    : PendingIntent.getService(context, ALARM_ID, intent, flags);
            am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    SystemClock.elapsedRealtime() + 15 * 60_000L, 15 * 60_000L, pi);
        } catch (Exception error) {
            android.util.Log.w("GrowBuddy", "cannot schedule guard alarm", error);
        }
    }

    static void scheduleServiceRestart(Context context, long delayMs) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, TvGuardService.class).putExtra("via", "restart");
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = Build.VERSION.SDK_INT >= 26
                    ? PendingIntent.getForegroundService(context, SERVICE_REQUEST, intent, flags)
                    : PendingIntent.getService(context, SERVICE_REQUEST, intent, flags);
            am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    SystemClock.elapsedRealtime() + delayMs, pi);
        } catch (Exception error) {
            android.util.Log.w("GrowBuddy", "cannot schedule service restart", error);
        }
    }
}

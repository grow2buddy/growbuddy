package com.growbuddy.tv;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * 开机自启：电视通电开机后自动拉起「宝贝快长大」大屏。
 *
 * 三条经验（参考 Launch on Boot / Kodi，以及题了个题、答题续时这类电视学习 App 的做法）：
 * 1. 不立刻 startActivity。电视开机后 WiFi 要几十秒才连上、桌面也还在加载，
 *    这时候抢前台很容易被系统弹回桌面，所以排延迟；电视开机快慢差得远，给三次机会。
 * 2. 只有之前成功连接过电脑（SharedPreferences 里有 server）才自启，
 *    避免没配置过的电视开机就弹出「还没有连接电脑」。
 * 3. 光靠开机广播不够：国产电视会拦第三方自启、待机唤醒不发广播、升级后进程被杀。
 *    所以这里同时拉起 TvGuardService 常驻，广播没到也还有别的路子把看板拉回来。
 */
public class BootReceiver extends BroadcastReceiver {

    /** 开机后等系统把桌面和网络准备好，再接管画面；三次阶梯，覆盖慢开机机型 */
    private static final long[] LADDER_MS = {8_000L, 20_000L, 45_000L};
    /** 覆盖升级后进程被杀，稍等一下再拉，别和系统安装确认页抢前台 */
    private static final long UPDATE_DELAY_MS = 5_000L;
    private static final long UPDATE_RETRY_MS = 18_000L;
    private static final int REQUEST_BASE = 1001;

    /**
     * 认这些广播：
     * - BOOT_COMPLETED：标准开机
     * - QUICKBOOT_POWERON：不少国产电视/盒子的「快速开机」，HTC 还发过私有版
     * - MY_PACKAGE_REPLACED：覆盖安装完成后，系统不再自动打开应用
     * - TCL / 海信：两家固件自己发的开机广播，部分机型只有这一条
     */
    private static boolean handled(String action) {
        return Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)
                || "com.htc.intent.action.QUICKBOOT_POWERON".equals(action)
                || "com.tcl.android.intent.action.BOOT_COMPLETED".equals(action)
                || "com.hisense.intent.action.BOOT_COMPLETED".equals(action);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : intent.getAction();
        if (!handled(action)) return;

        // 凭据存储还没解锁时读不到配置（会拿到空 server），等系统解锁后再处理
        if (userLocked(context)) return;

        SharedPreferences sp = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        String server = sp.getString(MainActivity.KEY_SERVER, null);
        boolean configured = server != null && !server.trim().isEmpty();

        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            // 覆盖升级后系统会直接杀掉进程，家长不会再拿遥控器点一次图标
            sp.edit()
                    .putLong("lastUpdateAt", System.currentTimeMillis())
                    .putBoolean("guardPaused", false)
                    .apply();
            TvGuardService.ensure(context, "update");
            if (configured) {
                scheduleLaunch(context, REQUEST_BASE, UPDATE_DELAY_MS, false);
                scheduleLaunch(context, REQUEST_BASE + 1, UPDATE_RETRY_MS, false);
            }
            return;
        }

        // 留脚印：这台电视这次开机到底收到广播没有、是哪个 action，电视端浮层和回传日志都靠它
        sp.edit()
                .putString("lastBootAction", action)
                .putLong("lastBootAt", System.currentTimeMillis())
                .putInt("lastBootCount", bootCount(context))
                .putLong("lastBootElapsed", SystemClock.elapsedRealtime())
                .putBoolean("bootShown", false)
                .putBoolean("guardPaused", false)
                .apply();

        // 服务先起：哪怕这一次 Activity 被系统拦下来，守护还在，后面还有机会
        TvGuardService.ensure(context, "boot");

        if (!configured) return;

        for (int i = 0; i < LADDER_MS.length; i++) {
            scheduleLaunch(context, REQUEST_BASE + i, LADDER_MS[i], true);
        }
    }

    private void scheduleLaunch(Context context, int requestCode, long delayMs, boolean boot) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (boot) launch.putExtra("boot", true);
        PendingIntent pi = PendingIntent.getActivity(context, requestCode, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            startNow(context, launch);
            return;
        }

        // 用 ELAPSED_REALTIME：开机时系统时间往往还没对时，RTC 会算错。
        // WAKEUP 版本能在待机时把电视叫醒，且不需要额外权限。
        long triggerAt = SystemClock.elapsedRealtime() + delayMs;
        try {
            if (canScheduleExact(am)) {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                // Android 12+ 没拿到精确闹钟权限时退回不精确版本：几秒误差可以接受，总比抛异常强
                am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Exception error) {
            try {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } catch (Exception ignored) {
                startNow(context, launch);
            }
        }
    }

    private static boolean canScheduleExact(AlarmManager am) {
        if (Build.VERSION.SDK_INT < 31) return true;
        try {
            return am.canScheduleExactAlarms();
        } catch (Exception error) {
            return false;
        }
    }

    /** 开机广播可能早于用户解锁到达，这时候读 SharedPreferences 是空的 */
    private static boolean userLocked(Context context) {
        if (Build.VERSION.SDK_INT < 24) return false;
        try {
            android.os.UserManager manager =
                    (android.os.UserManager) context.getSystemService(Context.USER_SERVICE);
            return manager != null && !manager.isUserUnlocked();
        } catch (Exception error) {
            return false;
        }
    }

    private void startNow(Context context, Intent launch) {
        try {
            context.startActivity(launch);
        } catch (Exception ignored) {
            // 部分定制系统会拦截后台启动，交给守护服务和用户手动打开
        }
    }

    /** 系统开机计数：同一个值说明是「这一次开机」，比读系统时间靠谱 */
    static int bootCount(Context context) {
        try {
            return Settings.Global.getInt(context.getContentResolver(), "boot_count", -1);
        } catch (Exception error) {
            return -1;
        }
    }
}

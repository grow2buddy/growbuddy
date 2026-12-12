package com.growbuddy.tv;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;

/**
 * 开机自启：电视通电开机后自动拉起「宝贝快长大」大屏。
 *
 * 两个关键点（参考 Launch on Boot / Kodi 这类成熟实现）：
 * 1. 不立刻 startActivity。电视开机后 WiFi 要几十秒才连上、桌面也还在加载，
 *    这时候抢前台很容易被系统弹回桌面，所以排一个延迟再起。
 * 2. 只有之前成功连接过电脑（SharedPreferences 里有 server）才自启，
 *    避免没配置过的电视开机就弹出「还没有连接电脑」。
 */
public class BootReceiver extends BroadcastReceiver {

    /** 开机后等系统把桌面和网络准备好，再接管画面 */
    private static final long DELAY_MS = 10_000L;
    /** 部分电视会先弹桌面再加载应用，补一次兜底，避免第一次被抢回 */
    private static final long RETRY_MS = 26_000L;
    private static final int REQUEST_CODE = 1001;
    private static final int REQUEST_CODE_RETRY = 1002;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !"android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            return;
        }

        SharedPreferences sp = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        String server = sp.getString(MainActivity.KEY_SERVER, null);
        // 留个脚印，方便排查「开机到底有没有收到广播」
        sp.edit()
                .putString("lastBootAction", action)
                .putLong("lastBootAt", System.currentTimeMillis())
                .apply();
        if (server == null || server.trim().isEmpty()) {
            return;
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        launch.putExtra("boot", true);

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            startNow(context, launch);
            return;
        }

        schedule(am, context, launch, REQUEST_CODE, DELAY_MS);
        schedule(am, context, launch, REQUEST_CODE_RETRY, RETRY_MS);
    }

    private void schedule(AlarmManager am, Context context, Intent launch, int requestCode, long delay) {
        PendingIntent pi = PendingIntent.getActivity(context, requestCode, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // 用 ELAPSED_REALTIME：开机时系统时间往往还没对时，RTC 会算错
        long triggerAt = SystemClock.elapsedRealtime() + delay;
        try {
            if (Build.VERSION.SDK_INT >= 23) {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME, triggerAt, pi);
            }
        } catch (Exception e) {
            startNow(context, launch);
        }
    }

    private void startNow(Context context, Intent launch) {
        try {
            context.startActivity(launch);
        } catch (Exception ignored) {
            // 部分定制系统会拦截后台启动，交给用户手动打开
        }
    }
}
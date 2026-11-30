package com.growbuddy.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/** 前台服务：在其他应用上方显示兑换屏幕时间的悬浮倒计时，到点后切换为「时间到啦」。 */
public class ScreenTimeService extends Service {

  public static final String ACTION_START = "com.growbuddy.app.SCREEN_TIME_START";
  public static final String EXTRA_TITLE = "title";
  public static final String EXTRA_DEVICE = "device";
  public static final String EXTRA_CHILD_NAME = "childName";
  public static final String EXTRA_ENDS_AT = "endsAt";
  public static final String EXTRA_MINUTES = "minutes";

  private static final String CHANNEL_ID = "screen_time";
  private static final int NOTIFICATION_ID = 4211;
  private static final String PREFS = "screen_time_overlay";
  private static final long RESTORE_GRACE_MS = 30 * 60 * 1000L;

  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Runnable ticker = new Runnable() {
    @Override
    public void run() {
      update();
    }
  };

  private WindowManager windowManager;
  private View overlayView;
  private View dimView;
  private TextView titleView;
  private TextView deviceView;
  private TextView remainingView;
  private TextView hintView;
  private ProgressBar progressView;
  private Button dismissButton;

  private String title = "屏幕时间";
  private String device = "平板";
  private String childName = "宝贝";
  private long endsAt;
  private int minutes;
  private boolean ended;
  private long lastNotificationAt;

  @Nullable
  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null && intent.hasExtra(EXTRA_ENDS_AT)) {
      title = intent.getStringExtra(EXTRA_TITLE);
      device = intent.getStringExtra(EXTRA_DEVICE);
      childName = intent.getStringExtra(EXTRA_CHILD_NAME);
      endsAt = intent.getLongExtra(EXTRA_ENDS_AT, 0L);
      minutes = intent.getIntExtra(EXTRA_MINUTES, 0);
      saveState();
      // 同一个服务收到新的计时时，重建悬浮窗，避免沿用上一次的「时间到啦」状态
      ended = false;
      lastNotificationAt = 0L;
      removeOverlay();
    } else {
      restoreState();
    }

    if (title == null || title.isEmpty()) title = "屏幕时间";
    if (device == null || device.isEmpty()) device = "平板";
    if (childName == null || childName.isEmpty()) childName = "宝贝";

    if (endsAt <= 0L) {
      stopImmediately();
      return START_NOT_STICKY;
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
      stopImmediately();
      return START_NOT_STICKY;
    }

    startForegroundCompat();
    showOverlay();
    handler.removeCallbacks(ticker);
    handler.post(ticker);
    return START_STICKY;
  }

  /** 已被 startForegroundService 启动时必须先进入前台，再安全退出 */
  private void stopImmediately() {
    startForegroundCompat();
    stopForegroundCompat();
    stopSelf();
  }

  private void startForegroundCompat() {
    createChannel();
    Notification notification = buildNotification(false, "剩余时间");
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
          NOTIFICATION_ID,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
    } else {
      startForeground(NOTIFICATION_ID, notification);
    }
  }

  private void createContainer() {
    windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    overlayView = LayoutInflater.from(this).inflate(R.layout.overlay_screen_time, null);
    dimView = overlayView.findViewById(R.id.overlay_dim);
    titleView = overlayView.findViewById(R.id.overlay_title);
    deviceView = overlayView.findViewById(R.id.overlay_device);
    remainingView = overlayView.findViewById(R.id.overlay_remaining);
    hintView = overlayView.findViewById(R.id.overlay_hint);
    progressView = overlayView.findViewById(R.id.overlay_progress);
    dismissButton = overlayView.findViewById(R.id.overlay_dismiss);

    dismissButton.setOnClickListener(v -> dismissOverlay());

    titleView.setText(title);
    deviceView.setText(describeDevice());
    hintView.setText("到点会提醒你");
  }

  private void showOverlay() {
    if (overlayView != null) return;
    try {
      createContainer();
      WindowManager.LayoutParams params = new WindowManager.LayoutParams(
          WindowManager.LayoutParams.WRAP_CONTENT,
          WindowManager.LayoutParams.WRAP_CONTENT,
          overlayType(),
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
              | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
          PixelFormat.TRANSLUCENT);
      params.gravity = Gravity.TOP | Gravity.END;
      params.x = dp(16);
      params.y = dp(16);
      windowManager.addView(overlayView, params);
      if (endsAt <= System.currentTimeMillis()) {
        markEnded();
      }
    } catch (Exception error) {
      stopSelf();
    }
  }

  private int overlayType() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      return WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
    }
    return WindowManager.LayoutParams.TYPE_PHONE;
  }

  private void update() {
    if (overlayView == null) return;
    long remaining = endsAt - System.currentTimeMillis();
    if (remaining <= 0L) {
      if (!ended) markEnded();
      return;
    }

    remainingView.setText(formatRemaining(remaining));
    long total = Math.max(1L, minutes * 60_000L);
    long elapsed = Math.max(0L, total - remaining);
    progressView.setProgress((int) Math.min(1000L, (elapsed * 1000L) / total));

    long now = System.currentTimeMillis();
    if (now - lastNotificationAt >= 10_000L) {
      lastNotificationAt = now;
      updateNotification(formatRemaining(remaining));
    }
    handler.postDelayed(ticker, 1000L);
  }

  private void markEnded() {
    if (ended) return;
    ended = true;
    handler.removeCallbacks(ticker);

    if (remainingView != null) remainingView.setText("00:00");
    if (progressView != null) progressView.setProgress(1000);
    if (titleView != null) titleView.setText("时间到啦");
    if (deviceView != null) deviceView.setText(childName + " 的" + device + "时间已用完");
    if (hintView != null) hintView.setText("先休息一下眼睛吧，点「知道啦」关闭提醒");
    if (dismissButton != null) dismissButton.setVisibility(View.VISIBLE);
    if (dimView != null) dimView.setVisibility(View.VISIBLE);

    try {
      WindowManager.LayoutParams params =
          (WindowManager.LayoutParams) overlayView.getLayoutParams();
      params.width = WindowManager.LayoutParams.MATCH_PARENT;
      params.height = WindowManager.LayoutParams.MATCH_PARENT;
      params.x = 0;
      params.y = 0;
      params.gravity = Gravity.CENTER;
      windowManager.updateViewLayout(overlayView, params);
    } catch (Exception ignored) {
      // 悬浮窗已被系统移除时忽略
    }

    vibrate();
    playSound();
    updateNotification("时间到啦");
  }

  private void vibrate() {
    try {
      Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
      if (vibrator == null || !vibrator.hasVibrator()) return;
      long[] pattern = new long[] { 0L, 300L, 150L, 300L };
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
      } else {
        vibrator.vibrate(pattern, -1);
      }
    } catch (Exception ignored) {
      // 设备不支持震动时忽略
    }
  }

  private void playSound() {
    try {
      Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
      Ringtone ringtone = RingtoneManager.getRingtone(this, uri);
      if (ringtone != null) ringtone.play();
    } catch (Exception ignored) {
      // 无法播放提示音时忽略
    }
  }

  private void dismissOverlay() {
    removeOverlay();
    handler.removeCallbacks(ticker);
    clearState();
    stopForegroundCompat();
    stopSelf();
  }

  private void removeOverlay() {
    if (overlayView == null || windowManager == null) return;
    try {
      windowManager.removeView(overlayView);
    } catch (Exception ignored) {
      // 已被系统移除
    }
    overlayView = null;
  }

  private String describeDevice() {
    return childName + " · " + device + (minutes > 0 ? " · 共 " + minutes + " 分钟" : "");
  }

  private static String formatRemaining(long ms) {
    long total = Math.max(0L, (ms + 999L) / 1000L);
    long hours = total / 3600L;
    long mins = (total % 3600L) / 60L;
    long secs = total % 60L;
    if (hours > 0L) {
      return String.format(java.util.Locale.US, "%d:%02d:%02d", hours, mins, secs);
    }
    return String.format(java.util.Locale.US, "%02d:%02d", mins, secs);
  }

  private Notification buildNotification(boolean finished, String text) {
    Intent open = new Intent(this, MainActivity.class);
    open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent pending = PendingIntent.getActivity(
        this,
        0,
        open,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    String contentTitle = finished ? "时间到啦" : childName + " 的" + device + "时间";
    return new NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_popup_reminder)
        .setContentTitle(contentTitle)
        .setContentText(text)
        .setOngoing(!finished)
        .setOnlyAlertOnce(true)
        .setContentIntent(pending)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .build();
  }

  private void updateNotification(String text) {
    try {
      NotificationManager manager =
          (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (manager != null) {
        manager.notify(NOTIFICATION_ID, buildNotification(ended, text));
      }
    } catch (Exception ignored) {
      // 通知不可用时忽略
    }
  }

  private void createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    try {
      NotificationManager manager =
          (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (manager == null) return;
      NotificationChannel channel = new NotificationChannel(
          CHANNEL_ID,
          "屏幕时间",
          NotificationManager.IMPORTANCE_LOW);
      channel.setDescription("兑换屏幕时间的倒计时与到点提醒");
      channel.setSound(null, null);
      manager.createNotificationChannel(channel);
    } catch (Exception ignored) {
      // 渠道已存在或系统不支持
    }
  }

  private void stopForegroundCompat() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE);
    } else {
      stopForeground(true);
    }
  }

  private void saveState() {
    try {
      SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
      prefs.edit()
          .putString(EXTRA_TITLE, title)
          .putString(EXTRA_DEVICE, device)
          .putString(EXTRA_CHILD_NAME, childName)
          .putLong(EXTRA_ENDS_AT, endsAt)
          .putInt(EXTRA_MINUTES, minutes)
          .apply();
    } catch (Exception ignored) {
      // 偏好写入失败时仅影响重启恢复
    }
  }

  private void restoreState() {
    try {
      SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
      title = prefs.getString(EXTRA_TITLE, "屏幕时间");
      device = prefs.getString(EXTRA_DEVICE, "平板");
      childName = prefs.getString(EXTRA_CHILD_NAME, "宝贝");
      endsAt = prefs.getLong(EXTRA_ENDS_AT, 0L);
      minutes = prefs.getInt(EXTRA_MINUTES, 0);
      if (endsAt > 0L && endsAt + RESTORE_GRACE_MS < System.currentTimeMillis()) {
        clearState();
        endsAt = 0L;
      }
    } catch (Exception ignored) {
      endsAt = 0L;
    }
  }

  private void clearState() {
    try {
      getSharedPreferences(PREFS, MODE_PRIVATE).edit().clear().apply();
    } catch (Exception ignored) {
      // 清理失败时忽略
    }
  }

  private int dp(int value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }

  @Override
  public void onDestroy() {
    handler.removeCallbacks(ticker);
    removeOverlay();
    super.onDestroy();
  }
}

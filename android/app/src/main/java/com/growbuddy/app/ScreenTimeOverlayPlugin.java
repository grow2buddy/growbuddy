package com.growbuddy.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** 屏幕时间悬浮窗：授权检查、启停前台倒计时服务。 */
@CapacitorPlugin(
    name = "ScreenTimeOverlay",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS })
    })
public class ScreenTimeOverlayPlugin extends Plugin {

  @PluginMethod
  public void getStatus(PluginCall call) {
    JSObject ret = new JSObject();
    boolean supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M;
    boolean canDraw = supported && Settings.canDrawOverlays(getContext());
    ret.put("supported", supported);
    ret.put("canDrawOverlays", canDraw);
    ret.put("notificationsGranted", notificationsGranted());
    call.resolve(ret);
  }

  @PluginMethod
  public void requestNotificationPermission(PluginCall call) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || notificationsGranted()) {
      call.resolve();
      return;
    }
    requestPermissionForAlias("notifications", call, "notificationPermissionCallback");
  }

  @PermissionCallback
  private void notificationPermissionCallback(PluginCall call) {
    call.resolve();
  }

  private boolean notificationsGranted() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
    return ContextCompat.checkSelfPermission(
        getContext(),
        Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
  }

  @PluginMethod
  public void requestOverlayPermission(PluginCall call) {
    Context context = getContext();
    try {
      Intent intent = new Intent(
          Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
          Uri.parse("package:" + context.getPackageName()));
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      context.startActivity(intent);
      JSObject ret = new JSObject();
      ret.put("requested", true);
      call.resolve(ret);
    } catch (Exception error) {
      call.reject("无法打开悬浮窗授权页，请到系统设置中手动授权");
    }
  }

  @PluginMethod
  public void start(PluginCall call) {
    Context context = getContext();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
      call.reject("未授予悬浮窗权限");
      return;
    }
    double endsAt = call.getDouble("endsAt", 0d);
    if (endsAt <= 0) {
      call.reject("缺少结束时间");
      return;
    }

    Intent intent = new Intent(context, ScreenTimeService.class);
    intent.setAction(ScreenTimeService.ACTION_START);
    intent.putExtra(ScreenTimeService.EXTRA_TITLE, call.getString("title", "屏幕时间"));
    intent.putExtra(ScreenTimeService.EXTRA_DEVICE, call.getString("device", "平板"));
    intent.putExtra(ScreenTimeService.EXTRA_CHILD_NAME, call.getString("childName", "宝贝"));
    intent.putExtra(ScreenTimeService.EXTRA_ENDS_AT, (long) endsAt);
    intent.putExtra(ScreenTimeService.EXTRA_MINUTES, call.getInt("minutes", 0));

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent);
      } else {
        context.startService(intent);
      }
      call.resolve();
    } catch (Exception error) {
      call.reject("无法启动屏幕时间提醒");
    }
  }

  @PluginMethod
  public void stop(PluginCall call) {
    Context context = getContext();
    context.stopService(new Intent(context, ScreenTimeService.class));
    call.resolve();
  }
}

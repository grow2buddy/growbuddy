package com.growbuddy.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** 从 Gitee 最新发行版检查、校验并调起系统 APK 安装界面。 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
  private static final String TAG = "AppUpdate";
  private static final String APK_NAME = "GrowBuddyMobile.apk";
  private static final String API_LATEST =
      "https://gitee.com/api/v5/repos/xl_wenqiang/growbuddy/releases/latest";
  private static final String RELEASE_PAGE = "https://gitee.com/xl_wenqiang/growbuddy/releases";
  private static final String DOWNLOAD_UA =
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Object checkLock = new Object();
  private final Object downloadLock = new Object();
  private final List<PluginCall> checkCalls = new ArrayList<>();
  private final List<PluginCall> downloadCalls = new ArrayList<>();
  private UpdateTask task;

  private static class UpdateTask {
    final String versionName;
    final long versionCode;
    final String notes;
    final long size;
    final String sha256;
    final String url;

    UpdateTask(String versionName, long versionCode, String notes, long size, String sha256, String url) {
      this.versionName = versionName;
      this.versionCode = versionCode;
      this.notes = notes;
      this.size = size;
      this.sha256 = sha256;
      this.url = url;
    }
  }

  @PluginMethod
  public void check(PluginCall call) {
    synchronized (checkLock) {
      checkCalls.add(call);
      if (checkCalls.size() > 1) return;
    }
    worker.execute(
        () -> {
          try {
            finishCheck(performCheck(), null);
          } catch (Exception error) {
            Log.w(TAG, "检查更新失败", error);
            finishCheck(null, readableMessage(error));
          }
        });
  }

  @PluginMethod
  public void download(PluginCall call) {
    synchronized (downloadLock) {
      downloadCalls.add(call);
      if (downloadCalls.size() > 1) return;
    }
    worker.execute(
        () -> {
          try {
            finishDownload(performDownload(), null);
          } catch (Exception error) {
            Log.w(TAG, "下载更新失败", error);
            finishDownload(null, readableMessage(error));
          }
        });
  }

  @PluginMethod
  public void install(PluginCall call) {
    UpdateTask current = task;
    if (current == null) {
      call.reject("没有可安装的更新，请先检查更新");
      return;
    }
    worker.execute(
        () -> {
          File apk = apkFile(current);
          boolean valid;
          try {
            valid = fileMatches(apk, current.size, current.sha256);
          } catch (Exception error) {
            valid = false;
          }
          if (!valid) {
            apk.delete();
            main.post(() -> call.reject("安装包校验失败，请重新下载"));
            return;
          }
          main.post(() -> launchInstaller(call, apk));
        });
  }

  @PluginMethod
  public void openInstallPermission(PluginCall call) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getActivity() == null) {
      call.resolve();
      return;
    }
    try {
      Intent intent =
          new Intent(
              Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
              Uri.parse("package:" + getContext().getPackageName()));
      getActivity().startActivity(intent);
      call.resolve();
    } catch (Exception error) {
      call.reject("无法打开安装权限设置：" + readableMessage(error));
    }
  }

  private JSObject performCheck() throws Exception {
    PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
    long currentCode =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode;
    JSObject base = new JSObject();
    base.put("currentVersionName", info.versionName);
    base.put("currentVersionCode", currentCode);
    base.put("releaseUrl", RELEASE_PAGE);

    JSONObject release = fetchJson(API_LATEST);
    String version = normalizeVersion(release.optString("tag_name"));
    if (version.isEmpty()) throw new Exception("发行版缺少有效版本号");
    JSONObject manifestAsset = findAsset(release.optJSONArray("assets"), "artifacts.json");
    if (manifestAsset == null) throw new Exception("最新发行版缺少 artifacts.json，请稍后重试");
    String manifestUrl = assetUrl(manifestAsset);
    if (manifestUrl.isEmpty()) throw new Exception("发行版清单缺少下载地址");
    JSONObject manifest = fetchJson(manifestUrl);
    if (!version.equals(normalizeVersion(manifest.optString("appVersion")))) {
      throw new Exception("发行版与清单版本不一致，请稍后重试");
    }
    JSONObject artifacts = manifest.optJSONObject("artifacts");
    JSONObject meta = artifacts == null ? null : artifacts.optJSONObject("mobileApk");
    if (meta == null) throw new Exception("发行版清单缺少手机安装包信息");
    String file = meta.optString("file");
    long size = meta.optLong("size", 0);
    String sha256 = meta.optString("sha256").toLowerCase();
    long remoteCode = meta.optLong("versionCode", 0);
    String remoteName = meta.optString("versionName");
    if (!APK_NAME.equals(file)
        || size <= 0
        || !isValidSha256(sha256)
        || remoteCode <= 0
        || !version.equals(remoteName)) {
      throw new Exception("手机安装包元数据不完整，请稍后重试");
    }
    if (remoteCode <= currentCode) {
      task = null;
      base.put("updateAvailable", false);
      return base;
    }
    JSONObject asset = findAsset(release.optJSONArray("assets"), APK_NAME);
    String url = asset == null ? "" : assetUrl(asset);
    if (url.isEmpty()) throw new Exception("最新发行版缺少 GrowBuddyMobile.apk 附件");
    task = new UpdateTask(remoteName, remoteCode, release.optString("body"), size, sha256, url);
    base.put("updateAvailable", true);
    base.put("latestVersionName", remoteName);
    base.put("latestVersionCode", remoteCode);
    base.put("notes", task.notes);
    base.put("size", size);
    base.put("sha256", sha256);
    base.put("downloadedBytes", 0);
    return base;
  }

  private JSObject performDownload() throws Exception {
    UpdateTask current = task;
    if (current == null) throw new Exception("请先检查更新");
    File target = apkFile(current);
    if (fileMatches(target, current.size, current.sha256)) {
      emitProgress(current.size, current.size);
      return downloadResult(current);
    }
    File dir = target.getParentFile();
    if (dir == null || (!dir.exists() && !dir.mkdirs())) throw new Exception("无法创建更新缓存目录");
    File part = new File(target.getPath() + ".part");
    if (part.exists() && !part.delete()) throw new Exception("无法清理未完成下载");
    HttpURLConnection connection = null;
    try {
      connection = openConnection(current.url, DOWNLOAD_UA, "*/*", 5 * 60 * 1000);
      int status = connection.getResponseCode();
      if (status < 200 || status >= 300) throw new Exception("下载失败：HTTP " + status);
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      long received = 0;
      long lastEmit = 0;
      try (InputStream input = connection.getInputStream();
          FileOutputStream output = new FileOutputStream(part)) {
        byte[] buffer = new byte[32 * 1024];
        int count;
        while ((count = input.read(buffer)) != -1) {
          output.write(buffer, 0, count);
          digest.update(buffer, 0, count);
          received += count;
          long now = System.currentTimeMillis();
          if (now - lastEmit >= 150) {
            lastEmit = now;
            emitProgress(received, current.size);
          }
        }
        output.getFD().sync();
      }
      if (received != current.size) {
        throw new Exception("下载文件大小不符：期望 " + current.size + "，实际 " + received);
      }
      String actual = toHex(digest.digest());
      if (!current.sha256.equals(actual)) throw new Exception("下载文件校验失败，请重试");
      if (target.exists() && !target.delete()) throw new Exception("无法替换旧安装包");
      if (!part.renameTo(target)) throw new Exception("无法保存已校验的安装包");
      emitProgress(received, received);
      return downloadResult(current);
    } catch (Exception error) {
      part.delete();
      throw error;
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  private void launchInstaller(PluginCall call, File apk) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
          && !getContext().getPackageManager().canRequestPackageInstalls()) {
        JSObject permission = new JSObject();
        permission.put("status", "permission-required");
        call.resolve(permission);
        return;
      }
      if (getActivity() == null) {
        call.reject("当前界面不可用，请重新打开应用后再试");
        return;
      }
      Uri uri =
          FileProvider.getUriForFile(
              getContext(), getContext().getPackageName() + ".fileprovider", apk);
      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.setDataAndType(uri, "application/vnd.android.package-archive");
      intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      getActivity().startActivity(intent);
      JSObject result = new JSObject();
      result.put("status", "started");
      call.resolve(result);
    } catch (Exception error) {
      call.reject("无法调起系统安装界面：" + readableMessage(error));
    }
  }

  private JSObject downloadResult(UpdateTask current) {
    JSObject result = new JSObject();
    result.put("status", "ready");
    result.put("latestVersionName", current.versionName);
    result.put("latestVersionCode", current.versionCode);
    result.put("notes", current.notes);
    result.put("downloadedBytes", current.size);
    result.put("size", current.size);
    return result;
  }

  private File apkFile(UpdateTask current) {
    return new File(
        new File(getContext().getCacheDir(), "updates"),
        current.versionCode + "-" + APK_NAME);
  }

  private void emitProgress(long received, long total) {
    JSObject progress = new JSObject();
    progress.put("received", received);
    progress.put("total", total);
    main.post(() -> notifyListeners("progress", progress));
  }

  private void finishCheck(JSObject result, String error) {
    main.post(
        () -> {
          List<PluginCall> calls;
          synchronized (checkLock) {
            calls = new ArrayList<>(checkCalls);
            checkCalls.clear();
          }
          for (PluginCall call : calls) {
            if (error == null) call.resolve(result);
            else call.reject(error);
          }
        });
  }

  private void finishDownload(JSObject result, String error) {
    main.post(
        () -> {
          List<PluginCall> calls;
          synchronized (downloadLock) {
            calls = new ArrayList<>(downloadCalls);
            downloadCalls.clear();
          }
          for (PluginCall call : calls) {
            if (error == null) call.resolve(result);
            else call.reject(error);
          }
        });
  }

  private static JSONObject fetchJson(String url) throws Exception {
    HttpURLConnection connection = null;
    try {
      connection = openConnection(url, "GrowBuddy-Mobile", "application/json", 10 * 1000);
      int status = connection.getResponseCode();
      if (status < 200 || status >= 300) throw new Exception("请求失败：HTTP " + status);
      try (InputStream input = connection.getInputStream()) {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        return new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
      }
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  private static HttpURLConnection openConnection(
      String url, String userAgent, String accept, int timeoutMs) throws Exception {
    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
    connection.setConnectTimeout(10 * 1000);
    connection.setReadTimeout(timeoutMs);
    connection.setInstanceFollowRedirects(true);
    connection.setRequestProperty("User-Agent", userAgent);
    connection.setRequestProperty("Accept", accept);
    return connection;
  }

  private static JSONObject findAsset(JSONArray assets, String name) {
    if (assets == null) return null;
    for (int index = 0; index < assets.length(); index += 1) {
      JSONObject asset = assets.optJSONObject(index);
      if (asset != null && name.equals(asset.optString("name"))) return asset;
    }
    return null;
  }

  private static String assetUrl(JSONObject asset) {
    String url = asset.optString("browser_download_url");
    return url.isEmpty() ? asset.optString("download_url") : url;
  }

  static String normalizeVersion(String tag) {
    String value = tag == null ? "" : tag.trim();
    if (value.startsWith("v") || value.startsWith("V")) value = value.substring(1);
    return value.matches("\\d+(?:\\.\\d+)*") ? value : "";
  }

  static boolean isValidSha256(String value) {
    return value != null && value.matches("[0-9a-f]{64}");
  }

  static boolean fileMatches(File file, long expectedSize, String expectedSha256) throws Exception {
    if (!file.isFile() || file.length() != expectedSize || !isValidSha256(expectedSha256)) return false;
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    try (FileInputStream input = new FileInputStream(file)) {
      byte[] buffer = new byte[32 * 1024];
      int count;
      while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
    }
    return toHex(digest.digest()).equals(expectedSha256.toLowerCase());
  }

  private static String toHex(byte[] bytes) {
    StringBuilder result = new StringBuilder(bytes.length * 2);
    for (byte value : bytes) result.append(String.format("%02x", value & 0xff));
    return result.toString();
  }

  private static String readableMessage(Exception error) {
    String message = error.getMessage();
    return message == null || message.trim().isEmpty() ? error.getClass().getSimpleName() : message;
  }
}

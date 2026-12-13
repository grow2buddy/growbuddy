package com.growbuddy.tv;

import android.net.Uri;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/**
 * 电视端与电脑端「宝贝快长大」的唯一通道：局域网 HTTP。
 *
 * 只做三件事：拼地址、发请求、把响应读成 JSONObject。
 * 不引入第三方库，用的是 Android 自带的 HttpURLConnection + org.json，
 * 这样 APK 体积和权限都保持最小。
 */
final class Api {

    private Api() {}

    static String url(String base, String path, String token, String childId) {
        StringBuilder sb = new StringBuilder(base);
        sb.append(path);
        sb.append(path.contains("?") ? '&' : '?');
        sb.append("token=").append(Uri.encode(token == null ? "" : token));
        if (childId != null && !childId.isEmpty()) {
            sb.append("&childId=").append(Uri.encode(childId));
        }
        return sb.toString();
    }

    static JSONObject get(String base, String path, String token, String childId) throws Exception {
        return request("GET", url(base, path, token, childId), null);
    }

    static JSONObject post(String base, String path, JSONObject body) throws Exception {
        return request("POST", url(base, path, "", null), body);
    }

    /** 带令牌的 POST：hello / 心跳这类需要鉴权的上报走这里 */
    static JSONObject post(String base, String path, String token, JSONObject body) throws Exception {
        return request("POST", url(base, path, token, null), body);
    }

    /** 给 ImageView 用：把接口里返回的相对路径拼成完整地址 */
    static String absolute(String base, String path) {
        if (path == null || path.isEmpty()) return null;
        if (path.startsWith("http://") || path.startsWith("https://")) return path;
        String root = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
        return root + (path.startsWith("/") ? path : "/" + path);
    }

    static byte[] bytes(String url) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(12000);
            InputStream input = connection.getInputStream();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = input.read(chunk)) > 0) {
                buffer.write(chunk, 0, read);
            }
            input.close();
            return buffer.toByteArray();
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static JSONObject request(String method, String url, JSONObject body) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setRequestMethod(method);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(9000);
            connection.setDefaultUseCaches(false);

            if (body != null) {
                byte[] payload = body.toString().getBytes("UTF-8");
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                connection.setFixedLengthStreamingMode(payload.length);
                OutputStream out = connection.getOutputStream();
                out.write(payload);
                out.close();
            }

            int code = connection.getResponseCode();
            InputStream stream = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String text = stream == null ? "" : readAll(stream);
            if (code >= 400) {
                String message = "HTTP " + code;
                try {
                    message = new JSONObject(text).optString("error", message);
                } catch (Exception ignored) {
                    // 非 JSON 响应就保留状态码
                }
                throw new Exception(message);
            }
            return text.isEmpty() ? new JSONObject() : new JSONObject(text);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String readAll(InputStream stream) throws Exception {
        BufferedReader reader = new BufferedReader(new InputStreamReader(stream, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) sb.append(line);
        reader.close();
        return sb.toString();
    }

    @SuppressWarnings("unused")
    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value == null ? "" : value, "UTF-8");
    }
}
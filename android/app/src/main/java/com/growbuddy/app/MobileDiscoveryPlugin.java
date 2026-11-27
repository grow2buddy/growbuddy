package com.growbuddy.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 局域网内发现运行「宝贝快长大」的电脑：UDP 广播探针，收集主机应答。 */
@CapacitorPlugin(name = "MobileDiscovery")
public class MobileDiscoveryPlugin extends Plugin {

  private static final String PROBE = "GROWBUDDY_PROBE";
  private final Handler main = new Handler(Looper.getMainLooper());

  @PluginMethod
  public void getStatus(PluginCall call) {
    String ip = localIpv4();
    JSObject ret = new JSObject();
    ret.put("ip", ip);
    ret.put("subnet", subnetOf(ip));
    ret.put("ssid", ssid());
    call.resolve(ret);
  }

  @PluginMethod
  public void discover(PluginCall call) {
    final int port = call.getInt("port", 18771);
    final int timeoutMs = call.getInt("timeoutMs", 1500);
    call.setKeepAlive(true);
    new Thread(
        () -> {
          JSObject result = runDiscovery(port, timeoutMs);
          main.post(
              () -> {
                if (result == null) {
                  call.reject("没能在局域网内搜索电脑，请检查 Wi-Fi");
                } else {
                  call.resolve(result);
                }
              });
        },
        "growbuddy-discovery")
        .start();
  }

  private JSObject runDiscovery(int port, int timeoutMs) {
    DatagramSocket socket = null;
    Map<String, JSObject> found = new LinkedHashMap<>();
    try {
      socket = new DatagramSocket();
      socket.setBroadcast(true);
      socket.setSoTimeout(250);

      byte[] probe = PROBE.getBytes("UTF-8");
      send(socket, probe, "255.255.255.255", port);
      String broadcast = subnetBroadcastOf(localIpv4());
      if (broadcast != null) send(socket, probe, broadcast, port);

      long deadline = System.currentTimeMillis() + Math.max(300, timeoutMs);
      byte[] buffer = new byte[2048];
      while (System.currentTimeMillis() < deadline) {
        DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
        try {
          socket.receive(packet);
        } catch (SocketTimeoutException timeout) {
          continue;
        }
        String text = new String(packet.getData(), 0, packet.getLength(), "UTF-8").trim();
        if (!text.startsWith("{")) continue;
        JSONObject json;
        try {
          json = new JSONObject(text);
        } catch (Exception ignored) {
          continue;
        }
        if (!"growbuddy".equals(json.optString("app"))) continue;
        String hostIp = packet.getAddress().getHostAddress();
        int hostPort = json.optInt("port", 18770);
        String key = hostIp + ":" + hostPort;
        if (found.containsKey(key)) continue;
        JSObject host = new JSObject();
        host.put("ip", hostIp);
        host.put("name", json.optString("name", "家里的电脑"));
        host.put("port", hostPort);
        found.put(key, host);
      }
    } catch (Exception error) {
      return null;
    } finally {
      if (socket != null) socket.close();
    }

    JSObject ret = new JSObject();
    ret.put("localIp", localIpv4());
    JSArray hosts = new JSArray();
    for (JSObject host : found.values()) hosts.put(host);
    ret.put("hosts", hosts);
    return ret;
  }

  private void send(DatagramSocket socket, byte[] probe, String address, int port) {
    try {
      InetAddress target = InetAddress.getByName(address);
      socket.send(new DatagramPacket(probe, probe.length, target, port));
    } catch (Exception ignored) {
      // 某个广播地址不可用时继续尝试其它地址
    }
  }

  private String localIpv4() {
    try {
      List<NetworkInterface> interfaces = Collections.list(NetworkInterface.getNetworkInterfaces());
      for (NetworkInterface ni : interfaces) {
        if (!ni.isUp() || ni.isLoopback()) continue;
        for (InetAddress address : Collections.list(ni.getInetAddresses())) {
          if (address instanceof Inet4Address && !address.isLoopbackAddress()) {
            String host = address.getHostAddress();
            if (host != null && !host.startsWith("127.")) return host;
          }
        }
      }
    } catch (Exception ignored) {
      // 读取网卡失败时返回空字符串，界面会回退到手动输入
    }
    return "";
  }

  private String subnetOf(String ip) {
    int[] parts = octets(ip);
    if (parts == null) return "";
    return parts[0] + "." + parts[1] + "." + parts[2] + ".0/24";
  }

  private String subnetBroadcastOf(String ip) {
    int[] parts = octets(ip);
    if (parts == null) return null;
    return parts[0] + "." + parts[1] + "." + parts[2] + ".255";
  }

  private int[] octets(String ip) {
    if (ip == null || ip.isEmpty()) return null;
    String[] segments = ip.split("\\.");
    if (segments.length != 4) return null;
    int[] parts = new int[4];
    try {
      for (int i = 0; i < 4; i += 1) parts[i] = Integer.parseInt(segments[i]);
    } catch (NumberFormatException error) {
      return null;
    }
    return parts;
  }

  private String ssid() {
    try {
      Context context = getContext().getApplicationContext();
      WifiManager wifi = (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
      if (wifi == null) return "";
      String name = wifi.getConnectionInfo().getSSID();
      if (name == null) return "";
      return name.replace("\"", "");
    } catch (Exception ignored) {
      return "";
    }
  }
}

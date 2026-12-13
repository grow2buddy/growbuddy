package com.growbuddy.tv;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 电视端自动发现电脑，同时听两套广播：
 *
 * - 18770（v1，旧格式）：电脑每 5 秒播一次「我在这、令牌是多少」，电视收到直接连。
 *   1.16.8 及以前的电脑端只会发这一种，保留它才不会让老版本电脑「连不上」。
 * - 18771（v2，通用格式，见 src/main/discovery/protocol.ts）：广播里只带一次性票据，
 *   电视拿票据去 POST /tv-link/pair 换令牌，明文广播里不再出现长期令牌。
 *
 * 电视还会主动往 18771 发一句「你在哪」，电脑立刻单播回一次——
 * 电视刚开机、或错过了上一轮广播时，不必干等 5 秒。
 *
 * 端口常量必须与电脑端 LAN_DISCOVERY_PORT / TV_BEACON_PORT 一致。
 */
final class Discovery {

    interface Listener {
        /** v1 广播：直接带令牌，老电脑才这么发 */
        void onLegacy(String[] urls, String token, String name);

        /** v2 广播：带 serverId 和一次性票据，电视凭票据换令牌 */
        void onServer(String serverId, String name, String[] urls, String ticket, String path);
    }

    static final int LEGACY_PORT = 18770;
    static final int LAN_PORT = 18771;

    private static final long QUERY_INTERVAL_MS = 15_000L;
    private static final String QUERY = "{\"gb\":\"query\",\"proto\":2,\"dev\":\"tv\"}";

    private final Listener listener;
    private DatagramSocket legacySocket;
    private DatagramSocket lanSocket;
    private Thread legacyThread;
    private Thread lanThread;
    private Thread queryThread;
    private volatile boolean running;

    Discovery(Listener listener) {
        this.listener = listener;
    }

    void start() {
        if (running) return;
        running = true;
        legacyThread = start("tv-discovery-legacy", new Runnable() {
            @Override
            public void run() {
                listen(true);
            }
        });
        lanThread = start("tv-discovery-lan", new Runnable() {
            @Override
            public void run() {
                listen(false);
            }
        });
        queryThread = start("tv-discovery-query", new Runnable() {
            @Override
            public void run() {
                queryLoop();
            }
        });
    }

    private Thread start(String name, Runnable body) {
        Thread thread = new Thread(body, name);
        thread.setDaemon(true);
        thread.start();
        return thread;
    }

    private void listen(boolean legacy) {
        int port = legacy ? LEGACY_PORT : LAN_PORT;
        while (running) {
            DatagramSocket current = null;
            try {
                current = new DatagramSocket(null);
                current.setReuseAddress(true);
                current.setBroadcast(true);
                current.bind(new InetSocketAddress(port));
                if (legacy) {
                    legacySocket = current;
                } else {
                    lanSocket = current;
                }
                byte[] buffer = new byte[8192];
                while (running) {
                    DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                    current.receive(packet);
                    handle(new String(packet.getData(), 0, packet.getLength(), "UTF-8"), legacy);
                }
            } catch (Exception ignored) {
                // 端口被占用或电视刚开机还没联网：关掉重来，5 秒后再试
            } finally {
                close(current);
            }
            if (!running) break;
            try {
                Thread.sleep(5000L);
            } catch (InterruptedException interrupted) {
                break;
            }
        }
    }

    /** 电视主动问一句：电脑收到会立刻单播回一次，比等下一轮广播快 */
    private void queryLoop() {
        while (running) {
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                socket.setBroadcast(true);
                byte[] data = QUERY.getBytes("UTF-8");
                for (InetAddress target : queryTargets()) {
                    socket.send(new DatagramPacket(data, data.length, target, LAN_PORT));
                }
            } catch (Exception ignored) {
                // 网络还没就绪就算了，下一轮再来
            } finally {
                close(socket);
            }
            try {
                Thread.sleep(QUERY_INTERVAL_MS);
            } catch (InterruptedException interrupted) {
                break;
            }
        }
    }

    private Set<InetAddress> queryTargets() {
        Set<InetAddress> targets = new LinkedHashSet<>();
        try {
            targets.add(InetAddress.getByName("255.255.255.255"));
        } catch (Exception ignored) {
            // 个别网络环境不允许受限广播
        }
        try {
            for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!nic.isUp() || nic.isLoopback()) continue;
                List<InterfaceAddress> addresses = nic.getInterfaceAddresses();
                for (InterfaceAddress address : addresses) {
                    InetAddress broadcast = address == null ? null : address.getBroadcast();
                    if (broadcast != null) targets.add(broadcast);
                }
            }
        } catch (Exception ignored) {
            // 拿不到网卡信息时只发受限广播
        }
        return targets;
    }

    private void handle(String text, boolean legacy) {
        try {
            JSONObject json = new JSONObject(text);
            if (legacy) {
                if (!"growbuddy-tv".equals(json.optString("service"))) return;
                String token = json.optString("token");
                if (token.isEmpty()) return;
                String[] urls = urlsOf(json);
                if (urls.length == 0) return;
                listener.onLegacy(urls, token, json.optString("name"));
                return;
            }
            if (!"growbuddy".equals(json.optString("service"))) return;
            if (json.optInt("proto", 0) < 2) return;
            String serverId = json.optString("serverId");
            if (serverId.isEmpty()) return;
            String[] urls = urlsOf(json);
            if (urls.length == 0) return;
            JSONArray services = json.optJSONArray("services");
            if (services == null) return;
            for (int i = 0; i < services.length(); i++) {
                JSONObject service = services.optJSONObject(i);
                if (service == null) continue;
                if (!"tv".equals(service.optString("id"))) continue;
                String ticket = service.optString("ticket");
                String path = service.optString("path", "/tv-link");
                if (ticket.isEmpty()) return;
                listener.onServer(serverId, json.optString("name"), urls, ticket, path);
                return;
            }
        } catch (Exception ignored) {
            // 非 JSON 或格式不对的包直接丢弃
        }
    }

    private String[] urlsOf(JSONObject json) {
        JSONArray list = json.optJSONArray("urls");
        if (list == null || list.length() == 0) return new String[0];
        String[] urls = new String[list.length()];
        for (int i = 0; i < list.length(); i++) {
            urls[i] = list.optString(i);
        }
        return urls;
    }

    void stop() {
        running = false;
        close(legacySocket);
        close(lanSocket);
        interrupt(legacyThread);
        interrupt(lanThread);
        interrupt(queryThread);
        legacyThread = null;
        lanThread = null;
        queryThread = null;
    }

    private void interrupt(Thread thread) {
        if (thread != null) thread.interrupt();
    }

    private void close(DatagramSocket socket) {
        if (socket == null) return;
        try {
            socket.close();
        } catch (Exception ignored) {
            // 已关闭
        }
    }
}
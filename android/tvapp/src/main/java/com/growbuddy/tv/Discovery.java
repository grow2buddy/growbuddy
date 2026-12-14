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
 * 电视端自动发现电脑（通用发现 v2，见 src/main/discovery/protocol.ts）。
 *
 * 电脑每 5 秒往 18771 广播一次「我是哪台电脑、在哪些地址、提供哪些服务」，
 * 广播里只带一次性票据，电视拿票据去 POST /tv-link/pair 换令牌，
 * 明文广播里不再出现长期令牌（v1 的 18770 广播已于 1.16.10 从电脑端移除）。
 *
 * 电视还会主动往 18771 发一句「你在哪」，电脑立刻单播回一次——
 * 刚开机、或错过了上一轮广播时，不必干等 5 秒。
 *
 * PORT 必须与电脑端 LAN_DISCOVERY_PORT 一致。
 */
final class Discovery {

    interface Listener {
        /** @param urls 电脑的可访问地址，多网卡时会有多个，按顺序试 */
        void onServer(String serverId, String name, String[] urls, String ticket, String path);
    }

    static final int PORT = 18771;

    private static final long QUERY_INTERVAL_MS = 15_000L;
    private static final String QUERY = "{\"gb\":\"query\",\"proto\":2,\"dev\":\"tv\"}";

    private final Listener listener;
    private DatagramSocket socket;
    private Thread thread;
    private Thread queryThread;
    private volatile boolean running;

    Discovery(Listener listener) {
        this.listener = listener;
    }

    void start() {
        if (running) return;
        running = true;
        thread = start("tv-discovery", new Runnable() {
            @Override
            public void run() {
                listen();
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

    private void listen() {
        while (running) {
            DatagramSocket current = null;
            try {
                current = new DatagramSocket(null);
                current.setReuseAddress(true);
                current.setBroadcast(true);
                current.bind(new InetSocketAddress(PORT));
                socket = current;
                byte[] buffer = new byte[8192];
                while (running) {
                    DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                    current.receive(packet);
                    handle(new String(packet.getData(), 0, packet.getLength(), "UTF-8"));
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
            DatagramSocket sender = null;
            try {
                sender = new DatagramSocket();
                sender.setBroadcast(true);
                byte[] data = QUERY.getBytes("UTF-8");
                for (InetAddress target : queryTargets()) {
                    sender.send(new DatagramPacket(data, data.length, target, PORT));
                }
            } catch (Exception ignored) {
                // 网络还没就绪就算了，下一轮再来
            } finally {
                close(sender);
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

    private void handle(String text) {
        try {
            JSONObject json = new JSONObject(text);
            if (!"growbuddy".equals(json.optString("service"))) return;
            if (json.optInt("proto", 0) < 2) return;
            String serverId = json.optString("serverId");
            if (serverId.isEmpty()) return;
            JSONArray list = json.optJSONArray("urls");
            if (list == null || list.length() == 0) return;
            JSONArray services = json.optJSONArray("services");
            if (services == null) return;
            String[] urls = new String[list.length()];
            for (int i = 0; i < list.length(); i++) {
                urls[i] = list.optString(i);
            }
            for (int i = 0; i < services.length(); i++) {
                JSONObject service = services.optJSONObject(i);
                if (service == null) continue;
                if (!"tv".equals(service.optString("id"))) continue;
                String ticket = service.optString("ticket");
                if (ticket.isEmpty()) return;
                listener.onServer(serverId, json.optString("name"), urls, ticket,
                        service.optString("path", "/tv-link"));
                return;
            }
        } catch (Exception ignored) {
            // 非 JSON 或格式不对的包直接丢弃
        }
    }

    void stop() {
        running = false;
        close(socket);
        socket = null;
        if (thread != null) {
            thread.interrupt();
            thread = null;
        }
        if (queryThread != null) {
            queryThread.interrupt();
            queryThread = null;
        }
    }

    private void close(DatagramSocket target) {
        if (target == null) return;
        try {
            target.close();
        } catch (Exception ignored) {
            // 已关闭
        }
    }
}
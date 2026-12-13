package com.growbuddy.tv;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;

/**
 * 电视端自动发现电脑：电脑每 5 秒往局域网广播一次「我在这、令牌是多少」，
 * 电视收到就直接连上，家长不需要在电脑上点任何确认。
 *
 * 端口与电脑端 src/main/tvlink/beacon.ts 的 TV_BEACON_PORT 必须一致。
 */
final class Discovery {

    interface Listener {
        /** @param urls 电脑的可访问地址，多网卡时会有多个，按顺序试 */
        void onFound(String[] urls, String token, String name);
    }

    static final int PORT = 18770;

    private final Listener listener;
    private DatagramSocket socket;
    private Thread thread;
    private volatile boolean running;

    Discovery(Listener listener) {
        this.listener = listener;
    }

    void start() {
        if (running) return;
        running = true;
        thread = new Thread(new Runnable() {
            @Override
            public void run() {
                loop();
            }
        }, "tv-discovery");
        thread.setDaemon(true);
        thread.start();
    }

    private void loop() {
        while (running) {
            try {
                socket = new DatagramSocket(null);
                socket.setReuseAddress(true);
                socket.setBroadcast(true);
                socket.bind(new InetSocketAddress(PORT));
                byte[] buffer = new byte[4096];
                while (running) {
                    DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                    socket.receive(packet);
                    handle(new String(packet.getData(), 0, packet.getLength(), "UTF-8"));
                }
            } catch (Exception ignored) {
                // 端口被占用或电视刚开机还没联网：关掉重来，5 秒后再试
            } finally {
                close();
            }
            if (!running) break;
            try {
                Thread.sleep(5000L);
            } catch (InterruptedException interrupted) {
                break;
            }
        }
    }

    private void handle(String text) {
        try {
            JSONObject json = new JSONObject(text);
            if (!"growbuddy-tv".equals(json.optString("service"))) return;
            String token = json.optString("token");
            if (token.isEmpty()) return;
            JSONArray list = json.optJSONArray("urls");
            if (list == null || list.length() == 0) return;
            String[] urls = new String[list.length()];
            for (int i = 0; i < list.length(); i++) {
                urls[i] = list.optString(i);
            }
            listener.onFound(urls, token, json.optString("name"));
        } catch (Exception ignored) {
            // 非 JSON 或格式不对的包直接丢弃
        }
    }

    void stop() {
        running = false;
        close();
        if (thread != null) {
            thread.interrupt();
            thread = null;
        }
    }

    private void close() {
        DatagramSocket current = socket;
        socket = null;
        if (current != null) {
            try {
                current.close();
            } catch (Exception ignored) {
                // 已关闭
            }
        }
    }
}
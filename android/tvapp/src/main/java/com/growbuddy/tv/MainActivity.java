package com.growbuddy.tv;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * 电视端只是一个 WebView 壳：
 * 电脑端通过 adb 传入 server / token，页面与数据全部由电脑上的「宝贝快长大」提供。
 * 这样电视端 UI 升级不需要重新安装 APK。
 */
public class MainActivity extends Activity {
    private static final String BACKGROUND = "#0E1116";

    private WebView webView;
    private TextView hintView;
    private String loadedUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(BACKGROUND));

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        webView.setBackgroundColor(Color.parseColor(BACKGROUND));
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                hideHint();
            }

            @Override
            public void onReceivedError(
                    WebView view,
                    int errorCode,
                    String description,
                    String failingUrl) {
                if (failingUrl != null && failingUrl.equals(loadedUrl)) {
                    showHint("连接电脑失败\n\n请确认电脑上的「宝贝快长大」正在运行，"
                            + "并且电视与电脑连接同一个 Wi-Fi。\n\n按遥控器「确定」键重试");
                }
            }
        });

        hintView = new TextView(this);
        hintView.setTextColor(Color.parseColor("#F5F7FA"));
        hintView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        hintView.setGravity(Gravity.CENTER);
        hintView.setLineSpacing(10f, 1f);
        hintView.setPadding(120, 120, 120, 120);
        hintView.setBackgroundColor(Color.parseColor(BACKGROUND));
        hintView.setVisibility(View.GONE);
        hintView.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                if (loadedUrl != null) {
                    hideHint();
                    webView.loadUrl(loadedUrl);
                } else {
                    handleIntent(getIntent());
                }
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        root.addView(hintView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        // 电脑端重新启动电视端时，用新的 server / token 重新加载
        loadedUrl = null;
        handleIntent(intent);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    private void handleIntent(Intent intent) {
        String server = intent == null ? null : intent.getStringExtra("server");
        String token = intent == null ? null : intent.getStringExtra("token");

        if (server == null || server.trim().isEmpty()) {
            showHint("还没有连接电脑\n\n请打开电脑上的「宝贝快长大」，"
                    + "进入「家长中心 → 设置 → 智能家居 → 家庭电视大屏」，点击「连接电视」。");
            return;
        }

        String base = server.trim();
        if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        String url = base + "/tv-ui/";
        if (token != null && !token.isEmpty()) {
            url += "?token=" + Uri.encode(token);
        }

        if (url.equals(loadedUrl)) {
            hideHint();
            return;
        }
        loadedUrl = url;
        showHint("正在连接电脑…");
        webView.loadUrl(url);
    }

    private void showHint(String text) {
        hintView.setText(text);
        hintView.setVisibility(View.VISIBLE);
        hintView.requestFocus();
    }

    private void hideHint() {
        hintView.setVisibility(View.GONE);
        webView.requestFocus();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}

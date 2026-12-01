package com.bharatexplorer.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Bharat Explorer for Android.
 * The game is built into the app and served from https://appassets.androidplatform.net/, so Solo mode
 * plays fully offline. "Online" opens a game server's address so phone players meet everyone else.
 */
public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + ASSET_HOST + "/index.html";

    private WebView web;
    private volatile String currentUrl = "";

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.setStatusBarColor(Color.parseColor("#0b1026"));
        window.setNavigationBarColor(Color.parseColor("#0b1026"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b1026"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // name, outfit, solo progress and save codes
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // sound effects
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " BharatExplorerApp/" + BuildConfig.VERSION_NAME);

        web.addJavascriptInterface(new Bridge(), "BharatApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new GameClient());

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        web.loadUrl(HOME);
        hideSystemBars();
    }

    private boolean onBundledPage() {
        Uri u = Uri.parse(currentUrl);
        return ASSET_HOST.equals(u.getHost());
    }

    private void goHome(String error) {
        web.loadUrl(error == null || error.isEmpty() ? HOME : HOME + "?error=" + Uri.encode(error));
    }

    /** Turns "192.168.1.5:3000" or "mygame.up.railway.app" into a full address. Returns "" if invalid. */
    static String normalise(String input) {
        if (input == null) return "";
        String s = input.trim();
        if (s.isEmpty()) return "";
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            boolean local = s.startsWith("192.168.") || s.startsWith("10.") || s.startsWith("172.") || s.startsWith("localhost");
            s = (local ? "http://" : "https://") + s;
        }
        Uri u = Uri.parse(s);
        if (u.getHost() == null || u.getHost().isEmpty() || ASSET_HOST.equals(u.getHost())) return "";
        String port = u.getPort() > 0 ? ":" + u.getPort() : "";
        return u.getScheme() + "://" + u.getHost() + port + "/";
    }

    private class Bridge {
        /** Called by the built-in title screen when you choose "Online". */
        @JavascriptInterface
        public boolean openServer(String address) {
            if (!onBundledPage()) return false;
            final String url = normalise(address);
            if (url.isEmpty()) return false;
            runOnUiThread(() -> web.loadUrl(url));
            return true;
        }

        @JavascriptInterface
        public String defaultServer() {
            return BuildConfig.DEFAULT_SERVER_URL;
        }

        /** Saves a photo-mode picture to Pictures/BharatExplorer (Android 10+). */
        @JavascriptInterface
        public boolean savePhoto(String base64Jpeg, String fileName) {
            if (Build.VERSION.SDK_INT < 29 || base64Jpeg == null || base64Jpeg.length() > 20_000_000) return false;
            try {
                byte[] bytes = Base64.decode(base64Jpeg, Base64.DEFAULT);
                ContentValues v = new ContentValues();
                String name = fileName == null ? "bharat-explorer.jpg" : fileName.replaceAll("[^A-Za-z0-9._-]", "_");
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/BharatExplorer");
                Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) return false;
                    out.write(bytes);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("js", "text/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("webmanifest", "application/manifest+json");
        MIME.put("png", "image/png");
        MIME.put("svg", "image/svg+xml");
        MIME.put("ico", "image/x-icon");
    }

    private class GameClient extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            currentUrl = url == null ? "" : url;
        }

        /** Serves the built-in game files for https://appassets.androidplatform.net/... */
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!ASSET_HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            if (path.contains("..")) return notFound();
            String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
            try {
                InputStream in = getAssets().open("game" + path);
                WebResourceResponse r = new WebResourceResponse(MIME.getOrDefault(ext, "application/octet-stream"), "utf-8", in);
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-cache");
                r.setResponseHeaders(h);
                return r;
            } catch (Exception e) {
                return notFound();
            }
        }

        private WebResourceResponse notFound() {
            WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", null);
            r.setStatusCodeAndReasonPhrase(404, "Not Found");
            return r;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if (scheme.equals("http") || scheme.equals("https")) {
                // Game pages (built-in or the server you opened) stay in the app; rules and privacy pages too.
                Uri cur = Uri.parse(currentUrl);
                if (ASSET_HOST.equals(uri.getHost()) || (cur.getHost() != null && cur.getHost().equalsIgnoreCase(uri.getHost()))) return false;
            }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
                // No app can open it.
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !ASSET_HOST.equals(request.getUrl().getHost())) {
                goHome("Could not reach " + request.getUrl().getHost() + " (" + error.getDescription() + "). You can play Solo, or check the address and your internet.");
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (onBundledPage()) {
            new AlertDialog.Builder(this)
                    .setTitle("Bharat Explorer")
                    .setItems(new CharSequence[]{"Continue playing", "Main menu", "Exit"}, (d, which) -> {
                        if (which == 1) goHome("");
                        else if (which == 2) finish();
                    })
                    .show();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Online game")
                .setItems(new CharSequence[]{"Continue playing", "Reload", "Leave and play Solo", "Exit"}, (d, which) -> {
                    if (which == 1) web.reload();
                    else if (which == 2) goHome("");
                    else if (which == 3) finish();
                })
                .show();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    protected void onPause() {
        // Give the game a chance to save solo progress.
        web.evaluateJavascript("window.dispatchEvent(new Event('pagehide'))", null);
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}

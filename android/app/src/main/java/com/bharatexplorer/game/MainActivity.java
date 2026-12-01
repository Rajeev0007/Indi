package com.bharatexplorer.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/**
 * Bharat Explorer for Android: a full-screen web view that opens the game from your game server,
 * so phone players meet browser and desktop players in the same world.
 * On first start (or when the server can't be reached) it shows a setup screen to enter the server address.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "bharat";
    private static final String KEY_SERVER = "server_url";
    private static final String SETUP_PAGE = "file:///android_asset/setup.html";

    private WebView web;
    private SharedPreferences prefs;
    // The setup bridge only works while our own setup page is showing, never on a web page.
    private volatile boolean onSetupPage = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.setStatusBarColor(Color.parseColor("#0a1230"));
        window.setNavigationBarColor(Color.parseColor("#0a1230"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0a1230"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // saved name, outfit and save code
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // sound effects
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " BharatExplorerApp/" + BuildConfig.VERSION_NAME);

        web.addJavascriptInterface(new SetupBridge(), "BharatApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new GameClient());

        // Android 13+ delivers the Back gesture through this callback (onBackPressed is not called
        // for apps targeting Android 16).
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        String server = savedServer();
        if (server.isEmpty()) showSetup("");
        else web.loadUrl(server);
        hideSystemBars();
    }

    private String savedServer() {
        String saved = prefs.getString(KEY_SERVER, "");
        if (saved == null || saved.isEmpty()) saved = BuildConfig.DEFAULT_SERVER_URL;
        return saved == null ? "" : saved;
    }

    private void showSetup(String error) {
        String url = SETUP_PAGE + "?server=" + Uri.encode(savedServer()) + "&error=" + Uri.encode(error)
                + "&version=" + Uri.encode(BuildConfig.VERSION_NAME);
        onSetupPage = true;
        web.loadUrl(url);
    }

    /** Turns "192.168.1.5:3000" or "mygame.up.railway.app" into a full address. Returns "" if invalid. */
    static String normalise(String input) {
        if (input == null) return "";
        String s = input.trim();
        if (s.isEmpty()) return "";
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            // Local network addresses usually have no HTTPS; online hosts always do.
            boolean local = s.startsWith("192.168.") || s.startsWith("10.") || s.startsWith("172.") || s.startsWith("localhost");
            s = (local ? "http://" : "https://") + s;
        }
        Uri u = Uri.parse(s);
        if (u.getHost() == null || u.getHost().isEmpty()) return "";
        String port = u.getPort() > 0 ? ":" + u.getPort() : "";
        return u.getScheme() + "://" + u.getHost() + port + "/";
    }

    private boolean isGameUrl(Uri uri) {
        Uri server = Uri.parse(savedServer());
        return server.getHost() != null && server.getHost().equalsIgnoreCase(uri.getHost())
                && server.getPort() == uri.getPort() && server.getScheme().equalsIgnoreCase(uri.getScheme());
    }

    private class SetupBridge {
        @JavascriptInterface
        public String connect(String address) {
            if (!onSetupPage) return "";
            final String url = normalise(address);
            if (url.isEmpty()) return "";
            prefs.edit().putString(KEY_SERVER, url).apply();
            runOnUiThread(() -> web.loadUrl(url));
            return url;
        }
    }

    private class GameClient extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            onSetupPage = url != null && url.startsWith(SETUP_PAGE);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if (scheme.equals("file")) return !uri.toString().startsWith(SETUP_PAGE);
            if (isGameUrl(uri)) return false;
            // Anything else (other websites, email links) opens outside the game.
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
                // No app can open it.
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !onSetupPage) {
                showSetup("Could not reach " + savedServer() + " (" + error.getDescription() + ")");
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (onSetupPage) {
            if (!savedServer().isEmpty()) web.loadUrl(savedServer());
            else finish();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Bharat Explorer")
                .setItems(new CharSequence[]{"Continue playing", "Reload game", "Change server", "Exit"}, (d, which) -> {
                    if (which == 1) web.reload();
                    else if (which == 2) showSetup("");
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

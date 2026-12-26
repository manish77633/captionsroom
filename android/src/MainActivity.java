package com.yourbrand.aitool;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.*;

public final class MainActivity extends Activity {
    private static final String HOME = "https://caption.movictel.com/";
    private WebView web;
    private ProgressBar loading;
    private LinearLayout error;
    private TextView message;
    private String retryUrl = HOME;
    private ValueCallback<Uri[]> picker;

    private static boolean trusted(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
            && "caption.movictel.com".equalsIgnoreCase(uri.getHost())
            && uri.getUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setFitsSystemWindows(true);
        loading = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        loading.setContentDescription("Loading Captionroom");
        root.addView(loading, -1, -2);
        FrameLayout content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        web = new WebView(this);
        content.addView(web, -1, -1);
        error = new LinearLayout(this);
        error.setOrientation(LinearLayout.VERTICAL);
        error.setGravity(Gravity.CENTER);
        error.setPadding(32, 24, 32, 24);
        error.setBackgroundColor(0xff111315);
        message = new TextView(this);
        message.setTextColor(0xffeeeeee);
        message.setTextSize(17);
        message.setGravity(Gravity.CENTER);
        error.addView(message);
        Button retry = new Button(this);
        retry.setText("Retry");
        retry.setOnClickListener(v -> web.loadUrl(retryUrl));
        error.addView(retry);
        error.setVisibility(View.GONE);
        content.addView(error, -1, -1);
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!request.isForMainFrame()) return false;
                String path = uri.getPath();
                if (trusted(uri) && (path == null || !path.matches("/api/(tab/[a-f0-9]{32}/)?auth/google/?"))) return false;
                openBrowser(uri);
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                if (!trusted(Uri.parse(url))) {
                    view.stopLoading();
                    return;
                }
                retryUrl = url;
                error.setVisibility(View.GONE);
                loading.setVisibility(View.VISIBLE);
            }
            @Override public void onPageFinished(WebView view, String url) {
                loading.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError cause) {
                if (req.isForMainFrame()) showError("Could not load Captionroom. Check your internet connection and try again.");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse response) {
                if (req.isForMainFrame()) showError("Captionroom could not load this page (" + response.getStatusCode() + ").");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int progress) { loading.setProgress(progress); }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                try { startActivityForResult(params.createIntent(), 1); }
                catch (android.content.ActivityNotFoundException unavailable) {
                    picker = null;
                    callback.onReceiveValue(null);
                    toast("No file picker is available.");
                }
                return true;
            }
        });
        web.setDownloadListener((url, agent, disposition, mime, length) -> {
            Uri uri = Uri.parse(url);
            if (!trusted(uri)) {
                if ("https".equals(uri.getScheme())) openBrowser(uri);
                else toast("Open Captionroom in your browser to save this export.");
                return;
            }
            try {
                DownloadManager.Request request = new DownloadManager.Request(uri);
                String name = URLUtil.guessFileName(url, disposition, mime).replaceAll("[^a-zA-Z0-9._ -]", "_");
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                getSystemService(DownloadManager.class).enqueue(request);
                toast("Download started.");
            } catch (RuntimeException unavailable) { toast("Could not start the download."); }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private void openBrowser(Uri uri) {
        if (!"https".equalsIgnoreCase(uri.getScheme()) && !"http".equalsIgnoreCase(uri.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (android.content.ActivityNotFoundException unavailable) { toast("No browser is available."); }
    }
    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }
    private void showError(String text) {
        message.setText(text);
        loading.setVisibility(View.GONE);
        error.setVisibility(View.VISIBLE);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 1 && picker != null) {
            ValueCallback<Uri[]> callback = picker;
            picker = null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        web.saveState(state);
        super.onSaveInstanceState(state);
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}

package com.yourbrand.aitool;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.util.Base64;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.IOException;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.*;

public final class MainActivity extends Activity {
    private static final int PROOF_FLAGS = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;
    private static final String HOME = "https://caption.movictel.com/";
    private WebView web;
    private ProgressBar loading;
    private LinearLayout error;
    private TextView message;
    private String retryUrl = HOME;
    private ValueCallback<Uri[]> picker;
    private Uri pendingVideo;
    private OutputStream videoOutput;
    private String exportPage;
    private boolean savingVideo;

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
                if (trusted(uri) && path != null && path.matches("/api/(tab/[a-f0-9]{32}/)?auth/google/?")) {
                    beginGoogle(uri);
                    return true;
                }
                if (trusted(uri)) return false;
                openBrowser(uri);
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                if (!trusted(Uri.parse(url))) {
                    view.stopLoading();
                    return;
                }
                if (savingVideo) finishVideo(false);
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
                try {
                    Intent select = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    select.addCategory(Intent.CATEGORY_OPENABLE);
                    select.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    String[] types = params.getAcceptTypes();
                    if (types.length > 0 && java.util.Arrays.stream(types).allMatch(type -> type.contains("/"))) {
                        select.setType(types.length == 1 ? types[0] : "*/*");
                        if (types.length > 1) select.putExtra(Intent.EXTRA_MIME_TYPES, types);
                    } else {
                        // File inputs can specify extensions, which Android MIME filters do not accept.
                        select.setType("*/*");
                    }
                    select.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    startActivityForResult(select, 1);
                }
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
            if (url.startsWith("blob:") && trusted(Uri.parse(url.substring(5))) && trusted(Uri.parse(web.getUrl()))) {
                saveBlobVideo(url, disposition, mime);
                return;
            }
            if (!trusted(uri)) {
                if ("https".equals(uri.getScheme())) openBrowser(uri);
                else toast("This export could not be saved. Choose MP4 and export again.");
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
        if (!handleGoogleReturn(getIntent()) && (state == null || web.restoreState(state) == null)) web.loadUrl(HOME);
    }

    private void beginGoogle(Uri start) {
        try {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            String verifier = Base64.encodeToString(random, PROOF_FLAGS);
            String challenge = Base64.encodeToString(MessageDigest.getInstance("SHA-256")
                .digest(verifier.getBytes(StandardCharsets.US_ASCII)), PROOF_FLAGS);
            getPreferences(MODE_PRIVATE).edit().putString("google_verifier", verifier).commit();
            Uri.Builder external = Uri.parse(HOME + "api/auth/google").buildUpon()
                .appendQueryParameter("androidChallenge", challenge);
            String destination = start.getQueryParameter("returnTo");
            if (destination != null) external.appendQueryParameter("returnTo", destination);
            openBrowser(external.build());
        } catch (java.security.NoSuchAlgorithmException unavailable) {
            toast("Could not start Google sign-in.");
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleGoogleReturn(intent);
    }

    private boolean handleGoogleReturn(Intent intent) {
        Uri uri = intent.getData();
        if (uri == null || !trusted(uri) || !"/android/auth-return".equals(uri.getPath())) return false;
        String code = uri.getQueryParameter("code");
        String proof = getPreferences(MODE_PRIVATE).getString("google_verifier", "");
        if (code == null || !code.matches("[A-Za-z0-9_-]{43}") || !proof.matches("[A-Za-z0-9_-]{43}")) {
            toast("Google sign-in expired. Start again from Captionroom.");
            web.loadUrl(HOME + "login");
            return true;
        }
        String redeem = HOME + "api/auth/google/android-redeem";
        CookieManager.getInstance().setCookie(redeem, "cr_android_google=" + proof
            + "; Secure; HttpOnly; SameSite=Lax; Max-Age=120; Path=/api/auth/google/android-redeem", accepted -> {
            if (Boolean.TRUE.equals(accepted)) {
                getPreferences(MODE_PRIVATE).edit().remove("google_verifier").apply();
                web.loadUrl(redeem + "?code=" + code);
            } else {
                toast("Could not restore the Google session. Try signing in again.");
                web.loadUrl(HOME + "login");
            }
        });
        return true;
    }

    private void saveBlobVideo(String url, String disposition, String mime) {
        if (savingVideo) {
            toast("A video is already being saved.");
            return;
        }
        String name = URLUtil.guessFileName(url, disposition, mime).replaceAll("[^a-zA-Z0-9._ -]", "_");
        if (!name.toLowerCase(java.util.Locale.ROOT).endsWith(".mp4")) {
            name = "captionroom-export.mp4";
        }
        savingVideo = true;
        exportPage = web.getUrl();
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Captionroom");
            values.put(MediaStore.Video.Media.IS_PENDING, 1);
            pendingVideo = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
            if (pendingVideo == null) throw new IOException("MediaStore unavailable");
            videoOutput = getContentResolver().openOutputStream(pendingVideo);
            if (videoOutput == null) throw new IOException("Could not open video");
        } catch (IOException | RuntimeException failure) {
            finishVideo(false);
            return;
        }
        toast("Saving MP4 to Gallery...");
        String script = "(()=>{const x={state:'wait',offset:0};window.__captionroomExport=x;"
            + "fetch(" + JSONObject.quote(url) + ").then(r=>{if(!r.ok)throw Error();return r.blob()})"
            + ".then(b=>{if(!b.size||b.type.split(';')[0]!=='video/mp4')throw Error();x.blob=b;x.state='ready'})"
            + ".catch(()=>x.state='error')})()";
        web.evaluateJavascript(script, ignored -> nextVideoChunk(0));
    }
    private void nextVideoChunk(int waits) {
        if (!savingVideo) return;
        if (!exportPage.equals(web.getUrl()) || waits > 240) { finishVideo(false); return; }
        String script = "(()=>{const x=window.__captionroomExport;if(!x)return 'error';"
            + "if(x.state==='data'){const d=x.data;x.data=null;x.state='ready';return d}"
            + "if(x.state!=='ready')return x.state;if(x.offset>=x.blob.size)return 'done';"
            + "const reader=new FileReader();const end=Math.min(x.offset+262144,x.blob.size);x.state='wait';"
            + "reader.onload=()=>{x.data=reader.result.split(',')[1];x.offset=end;x.state='data'};"
            + "reader.onerror=()=>x.state='error';reader.readAsDataURL(x.blob.slice(x.offset,end));return 'wait'})()";
        web.evaluateJavascript(script, result -> {
            if (!savingVideo) return;
            try {
                Object value = new JSONTokener(result).nextValue();
                if (!(value instanceof String)) { finishVideo(false); return; }
                String data = (String) value;
                if ("done".equals(data)) finishVideo(true);
                else if ("error".equals(data)) finishVideo(false);
                else if ("wait".equals(data)) web.postDelayed(() -> nextVideoChunk(waits + 1), 25);
                else {
                    if (data.length() > 350000) throw new IOException("Unexpected video chunk");
                    videoOutput.write(Base64.decode(data, Base64.DEFAULT));
                    nextVideoChunk(0);
                }
            } catch (Exception failure) { finishVideo(false); }
        });
    }
    private void finishVideo(boolean saved) {
        if (!savingVideo) return;
        savingVideo = false;
        if (videoOutput != null) {
            try { videoOutput.close(); } catch (IOException failure) { saved = false; }
            videoOutput = null;
        }
        if (pendingVideo != null) {
            try {
                if (saved) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Video.Media.IS_PENDING, 0);
                    saved = getContentResolver().update(pendingVideo, values, null, null) == 1;
                }
                if (!saved) getContentResolver().delete(pendingVideo, null, null);
            } catch (RuntimeException failure) { saved = false; }
            pendingVideo = null;
        }
        if (exportPage != null && exportPage.equals(web.getUrl()))
            web.evaluateJavascript("delete window.__captionroomExport", null);
        toast(saved ? "MP4 saved to Gallery." : "Could not save MP4. Export again to retry.");
    }
    @Override protected void onDestroy() {
        finishVideo(false);
        super.onDestroy();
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
            if (result == RESULT_OK && data != null && data.getClipData() != null) {
                android.content.ClipData selected = data.getClipData();
                Uri[] files = new Uri[selected.getItemCount()];
                for (int i = 0; i < files.length; i++) files[i] = selected.getItemAt(i).getUri();
                callback.onReceiveValue(files);
            } else {
                callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            }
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

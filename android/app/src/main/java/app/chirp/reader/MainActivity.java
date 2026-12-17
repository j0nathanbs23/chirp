package app.chirp.reader;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Single-activity host for the local reader UI, plus the bridge the web layer calls.
 *
 * The bundle ships inside the APK (assets/www) and is loaded over file://, so the
 * WebView never needs the network for the interface itself. Only {@link Mirror}
 * talks to the outside world.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Chirp";
    private static final String START_URL = "file:///android_asset/www/index.html";
    private static final Pattern X_URL = Pattern.compile(
            "https?://(?:www\\.|mobile\\.)?(?:x|twitter)\\.com(?:/\\S*)?", Pattern.CASE_INSENSITIVE);

    private WebView webView;
    private volatile boolean pageReady;
    private String pendingLink;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Mirror.init(this);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF000000);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);

        // Never load x.com inside the shell: hand http(s) links back to the page,
        // which opens posts and profiles in-app and everything else in a browser.
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    deliverLink(url);
                    return true;
                }
                return false;
            }
        });
        webView.addJavascriptInterface(new Bridge(), "ChirpAndroid");

        setContentView(webView);
        webView.loadUrl(START_URL);

        pendingLink = linkFrom(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String link = linkFrom(intent);
        if (link != null) {
            deliverLink(link);
        }
    }

    /**
     * Back is the page's decision first — it owns the view stack — and only when the
     * page has nowhere to go does the activity finish.
     */
    @Override
    public void onBackPressed() {
        if (webView == null || !pageReady) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("(function(){"
                + "if (window.chirpBack && window.chirpBack()) { return 'in-app'; }"
                + "if (window.ChirpAndroid && window.ChirpAndroid.exit) { window.ChirpAndroid.exit(); return 'exit'; }"
                + "return 'none';"
                + "})()", null);
    }

    /** The X link carried by a VIEW or SEND intent, if any. */
    private static String linkFrom(Intent intent) {
        if (intent == null) {
            return null;
        }

        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            return shared == null ? null : firstLink(shared.toString());
        }

        if (!Intent.ACTION_VIEW.equals(intent.getAction())) {
            return null;
        }
        Uri data = intent.getData();
        String host = data == null ? null : data.getHost();
        if (host == null) {
            return null;
        }
        host = host.toLowerCase(Locale.US);
        boolean x = host.equals("x.com") || host.endsWith(".x.com");
        boolean twitter = host.equals("twitter.com") || host.endsWith(".twitter.com");
        return x || twitter ? data.toString() : null;
    }

    /** First x.com / twitter.com URL inside shared text, minus trailing punctuation. */
    private static String firstLink(String text) {
        Matcher matcher = X_URL.matcher(text);
        if (!matcher.find()) {
            return null;
        }
        String url = matcher.group();
        int end = url.length();
        while (end > 0 && ".,;:!?)]}\"'".indexOf(url.charAt(end - 1)) >= 0) {
            end--;
        }
        return url.substring(0, end);
    }

    /** Hands a link to the web layer, or parks it until the page reports ready. */
    private void deliverLink(final String url) {
        if (webView == null || !pageReady) {
            pendingLink = url;
            return;
        }
        webView.post(new Runnable() {
            @Override
            public void run() {
                evaluateOpen(url);
            }
        });
    }

    private void evaluateOpen(String url) {
        String script = "window.chirpOpen && window.chirpOpen(" + JSONObject.quote(url) + ");";
        webView.evaluateJavascript(script, null);
    }

    /** Calls {@code window.<function>(requestId, payload)} on the UI thread. */
    private void postResult(final String function, final String requestId, final String payload) {
        final String script = "window." + function + " && window." + function + "("
                + JSONObject.quote(requestId == null ? "" : requestId) + ","
                + JSONObject.quote(payload == null ? "" : payload) + ");";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(script, null);
                }
            }
        });
    }

    /** Runs a blocking read off the UI thread and posts the JSON back. */
    private void background(final String function, final String requestId, final Reader reader) {
        Thread worker = new Thread(new Runnable() {
            @Override
            public void run() {
                String payload;
                try {
                    payload = reader.read();
                } catch (Exception e) {
                    Log.w(TAG, "reader failed", e);
                    payload = "{\"ok\":false,\"error\":\"That request could not be completed.\"}";
                }
                postResult(function, requestId, payload);
            }
        }, "chirp-read");
        worker.setDaemon(true);
        worker.start();
    }

    private interface Reader {
        String read();
    }

    /** The JS bridge, exposed to the page as {@code window.ChirpAndroid}. */
    private class Bridge {

        @JavascriptInterface
        public void ready() {
            webView.post(new Runnable() {
                @Override
                public void run() {
                    pageReady = true;
                    String link = pendingLink;
                    pendingLink = null;
                    if (link != null) {
                        evaluateOpen(link);
                    }
                }
            });
        }

        /**
         * Per-domain answer to "does a tap on this domain land here?", because the
         * approval is granted per domain and users routinely miss one of the two.
         */
        @JavascriptInterface
        public String linkStatus() {
            return "{\"x\":" + handles("https://x.com/chirp")
                    + ",\"twitter\":" + handles("https://twitter.com/chirp") + "}";
        }

        /** True when Android resolves this URL to Chirp rather than to a browser. */
        private boolean handles(String url) {
            try {
                Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                probe.addCategory(Intent.CATEGORY_BROWSABLE);
                ResolveInfo resolved =
                        getPackageManager().resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY);
                return resolved != null && resolved.activityInfo != null
                        && getPackageName().equals(resolved.activityInfo.packageName);
            } catch (RuntimeException e) {
                Log.w(TAG, "could not read link handling status", e);
                return false;
            }
        }

        @JavascriptInterface
        public void openLinkSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    } catch (ActivityNotFoundException e) {
                        try {
                            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (ActivityNotFoundException ignored) {
                            Log.w(TAG, "no settings screen available");
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public void openExternally(String url) {
            if (url == null || url.isEmpty()) {
                return;
            }
            final String target = url;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
                        intent.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[]{
                                new ComponentName(MainActivity.this, MainActivity.class)});
                        startActivity(Intent.createChooser(intent, "Open with"));
                    } catch (RuntimeException e) {
                        Log.w(TAG, "could not open link externally", e);
                    }
                }
            });
        }

        @JavascriptInterface
        public void resolvePost(final String id, final String cursor, final String requestId) {
            if (id == null || !id.matches("\\d{1,25}")) {
                postResult("chirpPost", requestId,
                        "{\"ok\":false,\"error\":\"That link does not contain a post id.\"}");
                return;
            }
            final String safeCursor = cursor == null ? "" : cursor;
            background("chirpPost", requestId, new Reader() {
                @Override
                public String read() {
                    return TweetFetcher.post(id, safeCursor);
                }
            });
        }

        @JavascriptInterface
        public void resolveProfile(final String handle, final String requestId) {
            background("chirpProfile", requestId, new Reader() {
                @Override
                public String read() {
                    return TweetFetcher.profile(handle);
                }
            });
        }

        @JavascriptInterface
        public void resolveTimeline(final String requestId) {
            background("chirpTimeline", requestId, new Reader() {
                @Override
                public String read() {
                    return TweetFetcher.timeline(following());
                }
            });
        }

        /** The handles the user reads, as a JSON array string. */
        @JavascriptInterface
        public String following() {
            return Mirror.prefs().getString("following", "[]");
        }

        @JavascriptInterface
        public void setFollowing(String json) {
            String stored = "[]";
            try {
                JSONArray input = new JSONArray(json == null ? "[]" : json);
                JSONArray clean = new JSONArray();
                for (int i = 0; i < input.length(); i++) {
                    String handle = input.optString(i, "").trim().replace("@", "");
                    if (handle.matches("[A-Za-z0-9_]{1,15}") && clean.length() < 25) {
                        clean.put(handle);
                    }
                }
                stored = clean.toString();
            } catch (Exception e) {
                Log.w(TAG, "ignoring malformed following list", e);
            }
            Mirror.prefs().edit().putString("following", stored).apply();
        }

        @JavascriptInterface
        public String mirror() {
            return Mirror.base();
        }

        @JavascriptInterface
        public void setMirror(String value) {
            Mirror.setBase(value);
        }

        /** Hands a post's link to another app. */
        @JavascriptInterface
        public void share(String url) {
            if (url == null || url.isEmpty()) {
                return;
            }
            final String target = url;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_TEXT, target);
                    startActivity(Intent.createChooser(send, "Share post"));
                }
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            if (text == null || text.isEmpty()) {
                return;
            }
            final String value = text;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager clipboard =
                            (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (clipboard == null) {
                        return;
                    }
                    clipboard.setPrimaryClip(ClipData.newPlainText("Chirp", value));
                    Toast.makeText(MainActivity.this, "Link copied", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public String version() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return "{\"name\":" + JSONObject.quote(info.versionName == null ? "" : info.versionName)
                        + ",\"code\":" + info.versionCode + "}";
            } catch (Exception e) {
                return "{\"name\":\"\",\"code\":0}";
            }
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }
    }
}

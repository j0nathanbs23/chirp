package app.chirp.reader;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * HTTP plus a disk cache in front of the public mirror.
 *
 * Every request goes to {@link #base()}, which the user can override when a
 * network blocks the default host. Responses are cached by path, and a failed
 * request falls back to the cached copy, so a post you have already opened still
 * renders with no connection.
 */
final class Mirror {

    private static final String TAG = "Chirp";
    private static final String DEFAULT_BASE = "https://api.fxtwitter.com/2";
    private static final String PREFS = "chirp";
    private static final long MAX_STALE_MS = 7L * 24 * 60 * 60 * 1000;
    private static final String USER_AGENT =
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

    /** Whether the last {@link #get} on this thread came from the cache instead of the network. */
    private static final ThreadLocal<Boolean> CACHED = new ThreadLocal<>();

    private static Context app;

    private Mirror() {
    }

    static void init(Context context) {
        app = context.getApplicationContext();
    }

    static SharedPreferences prefs() {
        return app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /**
     * The mirror root, without a trailing slash. Accepts a bare host from the
     * settings field, so "api.fxtwitter.com" and "https://api.fxtwitter.com/2" both
     * work.
     */
    static String base() {
        String override = prefs().getString("mirror", "");
        if (override == null || override.trim().isEmpty()) {
            return DEFAULT_BASE;
        }
        String value = trimSlashes(override.trim());
        if (!value.startsWith("http")) {
            value = "https://" + value;
        }
        return value.endsWith("/2") || value.contains("/2/") ? value : value + "/2";
    }

    static void setBase(String value) {
        prefs().edit().putString("mirror", value == null ? "" : value.trim()).apply();
    }

    /** Live request, falling back to the cached copy when the network fails. */
    static JSONObject get(String path) {
        CACHED.set(Boolean.FALSE);
        JSONObject fresh = fetch(base() + path);
        if (fresh != null) {
            writeCache(path, fresh.toString());
            return fresh;
        }
        String stale = readCache(path);
        if (stale != null) {
            try {
                JSONObject cached = new JSONObject(stale);
                Log.i(TAG, "serving cached " + path);
                CACHED.set(Boolean.TRUE);
                return cached;
            } catch (Exception ignored) {
                // Unreadable cache entry: treat it as a miss.
            }
        }
        return null;
    }

    /** True when the last {@link #get} handed back a saved copy, so the page can say so. */
    static boolean fromCache() {
        return Boolean.TRUE.equals(CACHED.get());
    }

    /** Raw body from any URL, for X's own embed endpoint. Not cached. */
    static String getRaw(String endpoint) {
        try {
            String body = httpGet(endpoint);
            return body != null && body.trim().startsWith("{") ? body : null;
        } catch (Exception e) {
            Log.w(TAG, "request failed for " + endpoint, e);
            return null;
        }
    }

    private static JSONObject fetch(String endpoint) {
        try {
            String body = httpGet(endpoint);
            if (body == null || !body.trim().startsWith("{")) {
                return null;
            }
            JSONObject json = new JSONObject(body);
            int code = json.optInt("code", 200);
            if (code != 200) {
                Log.w(TAG, "mirror answered " + code + " for " + endpoint);
                return null;
            }
            return json;
        } catch (Exception e) {
            Log.w(TAG, "request failed for " + endpoint, e);
            return null;
        }
    }

    private static String httpGet(String endpoint) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(endpoint).openConnection();
        try {
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(10_000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", USER_AGENT);
            connection.setRequestProperty("Accept", "application/json");

            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                return null;
            }

            try (InputStream stream = new BufferedInputStream(connection.getInputStream())) {
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int read;
                while ((read = stream.read(chunk)) != -1) {
                    buffer.write(chunk, 0, read);
                }
                return buffer.toString(StandardCharsets.UTF_8.name());
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String trimSlashes(String value) {
        String trimmed = value;
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }

    private static File cacheFile(String path) {
        File dir = new File(app.getCacheDir(), "mirror");
        if (!dir.exists() && !dir.mkdirs()) {
            Log.w(TAG, "could not create cache directory " + dir);
        }
        return new File(dir, Integer.toHexString(path.hashCode()) + ".json");
    }

    private static void writeCache(String path, String body) {
        try (FileOutputStream out = new FileOutputStream(cacheFile(path))) {
            out.write(body.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            Log.w(TAG, "could not cache " + path, e);
        }
    }

    private static String readCache(String path) {
        File file = cacheFile(path);
        if (!file.exists() || System.currentTimeMillis() - file.lastModified() > MAX_STALE_MS) {
            return null;
        }
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
            return buffer.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            Log.w(TAG, "could not read cached " + path, e);
            return null;
        }
    }
}

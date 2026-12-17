package app.chirp.reader;

import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns mirror payloads into the JSON the web layer renders: posts, profiles and
 * a merged timeline.
 *
 * Sources, in order: the public mirror (post, conversation, profile), then X's
 * oEmbed endpoint for a post's text when the mirror is unreachable. No account,
 * cookie or token is used anywhere.
 */
final class TweetFetcher {

    private static final String TAG = "Chirp";
    private static final String OEMBED = "https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=";
    private static final int MAX_REPLIES = 12;
    private static final int MAX_TIMELINE_ACCOUNTS = 25;
    private static final int MAX_TIMELINE_POSTS = 200;

    private static final Pattern TAGS = Pattern.compile("<[^>]+>");
    private static final Pattern NUMERIC_ENTITY = Pattern.compile("&#(x?)([0-9a-fA-F]+);");
    private static final Pattern HANDLE = Pattern.compile("^[A-Za-z0-9_]{1,15}$");

    private TweetFetcher() {
    }

    /** One post with its ancestor chain and the first page of replies. */
    static String post(String id, String cursor) {
        StringBuilder path = new StringBuilder("/conversation/").append(id);
        if (cursor != null && !cursor.isEmpty()) {
            try {
                path.append("?cursor=").append(URLEncoder.encode(cursor, "UTF-8"));
            } catch (Exception ignored) {
                // An unencodable cursor just means the first page again.
            }
        }

        JSONObject conversation = Mirror.get(path.toString());
        JSONObject status = conversation == null ? null : conversation.optJSONObject("status");
        if (status == null) {
            JSONObject single = Mirror.get("/status/" + id);
            status = single == null ? null : single.optJSONObject("status");
        }
        if (status != null) {
            return detail(conversation, status);
        }

        JSONObject embed = embed(id);
        if (embed != null) {
            return fromEmbed(id, embed);
        }

        return failure("Neither the public mirror nor X's embed endpoint handed back this post. "
                + "It may be deleted or protected, or this network is blocked.");
    }

    private static String detail(JSONObject conversation, JSONObject status) {
        try {
            JSONObject out = new JSONObject();
            JSONArray thread = new JSONArray();
            JSONArray raw = conversation == null ? null : conversation.optJSONArray("thread");
            String focalId = status.optString("id", "");
            if (raw != null) {
                for (int i = 0; i < raw.length(); i++) {
                    JSONObject item = raw.optJSONObject(i);
                    if (item == null || focalId.equals(item.optString("id", ""))) {
                        continue;
                    }
                    thread.put(livePost(item, true));
                }
            }

            out.put("ok", true);
            out.put("post", livePost(status, true));
            out.put("thread", thread);
            out.put("replies", replies(conversation));
            JSONObject cursor = conversation == null ? null : conversation.optJSONObject("cursor");
            out.put("cursor", cursor == null ? "" : cursor.optString("bottom", ""));
            out.put("cached", Mirror.fromCache());
            return out.toString();
        } catch (Exception e) {
            Log.w(TAG, "could not read post", e);
            return failure("That post could not be read.");
        }
    }

    /** An account and its most recent posts. */
    static String profile(String handle) {
        String clean = handle == null ? "" : handle.trim().replace("@", "");
        if (!HANDLE.matcher(clean).matches()) {
            return failure("That is not a valid handle.");
        }

        JSONObject body = Mirror.get("/profile/" + clean);
        boolean cached = Mirror.fromCache();
        JSONObject user = body == null ? null : body.optJSONObject("user");
        if (user == null) {
            return failure("The public mirror did not return @" + clean
                    + ". The account may be suspended, protected, or renamed.");
        }

        try {
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("account", account(user));

            // Plenty of accounts answer the profile call but not the status list.
            JSONObject statuses = Mirror.get("/profile/" + clean + "/statuses");
            cached = cached || Mirror.fromCache();
            JSONArray results = statuses == null ? null : statuses.optJSONArray("results");
            JSONArray posts = new JSONArray();
            if (results != null) {
                for (int i = 0; i < results.length(); i++) {
                    JSONObject item = results.optJSONObject(i);
                    if (item != null) {
                        posts.put(livePost(item, true));
                    }
                }
            }
            out.put("posts", posts);
            out.put("cached", cached);
            return out.toString();
        } catch (Exception e) {
            Log.w(TAG, "could not read profile " + clean, e);
            return failure("That profile could not be read.");
        }
    }

    /** Every account in the following list, merged newest first. */
    static String timeline(String handlesJson) {
        List<String> handles = new ArrayList<>();
        try {
            JSONArray stored = new JSONArray(handlesJson == null ? "[]" : handlesJson);
            for (int i = 0; i < stored.length() && handles.size() < MAX_TIMELINE_ACCOUNTS; i++) {
                String handle = stored.optString(i, "").trim().replace("@", "");
                if (HANDLE.matcher(handle).matches() && !handles.contains(handle)) {
                    handles.add(handle);
                }
            }
        } catch (Exception ignored) {
            // A broken stored list just means an empty timeline.
        }

        boolean cached = false;
        Map<String, JSONObject> merged = new LinkedHashMap<>();
        for (String handle : handles) {
            JSONObject body = Mirror.get("/profile/" + handle + "/statuses");
            cached = cached || Mirror.fromCache();
            JSONArray results = body == null ? null : body.optJSONArray("results");
            if (results == null) {
                continue;
            }
            for (int i = 0; i < results.length(); i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                try {
                    JSONObject post = livePost(item, true);
                    merged.put(post.optString("id", ""), post);
                } catch (Exception ignored) {
                    // Skip one unreadable post rather than dropping the timeline.
                }
                if (merged.size() >= MAX_TIMELINE_POSTS) {
                    break;
                }
            }
        }

        List<JSONObject> posts = new ArrayList<>(merged.values());
        posts.sort(new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject left, JSONObject right) {
                return Long.compare(right.optLong("timestamp", 0), left.optLong("timestamp", 0));
            }
        });

        try {
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("posts", new JSONArray(posts));
            out.put("cached", cached);
            return out.toString();
        } catch (Exception e) {
            Log.w(TAG, "could not build timeline", e);
            return failure("The timeline could not be built.");
        }
    }

    private static JSONObject livePost(JSONObject status, boolean withQuote) throws Exception {
        JSONObject out = new JSONObject();
        out.put("id", status.optString("id", ""));
        out.put("url", status.optString("url", "https://x.com/i/status/" + status.optString("id", "")));
        out.put("text", status.optString("text", ""));
        long timestamp = status.optLong("created_timestamp", 0);
        out.put("timestamp", timestamp);
        out.put("dateLabel", label(timestamp));
        out.put("author", account(status.optJSONObject("author")));
        out.put("media", media(status));
        out.put("poll", poll(status));
        out.put("sensitive", status.optBoolean("possibly_sensitive", false));
        out.put("likes", status.optInt("likes", 0));
        out.put("replies", status.optInt("replies", 0));
        out.put("reposts", status.optInt("reposts", 0));
        out.put("views", status.optInt("views", 0));
        JSONObject repostedBy = status.optJSONObject("reposted_by");
        out.put("repostedBy", repostedBy == null
                ? JSONObject.NULL
                : new JSONObject()
                        .put("handle", repostedBy.optString("screen_name", ""))
                        .put("name", repostedBy.optString("name", "")));
        JSONObject quote = withQuote ? status.optJSONObject("quote") : null;
        out.put("quote", quote == null ? JSONObject.NULL : livePost(quote, false));
        return out;
    }

    private static JSONObject account(JSONObject author) throws Exception {
        if (author == null) {
            return new JSONObject();
        }
        JSONObject verification = author.optJSONObject("verification");
        JSONObject out = new JSONObject();
        out.put("handle", author.optString("screen_name", ""));
        out.put("name", author.optString("name", ""));
        out.put("bio", author.optString("description", ""));
        out.put("avatar", author.optString("avatar_url", ""));
        out.put("banner", author.optString("banner_url", ""));
        out.put("followers", author.optInt("followers", 0));
        out.put("verified", verification != null && verification.optBoolean("verified", false));
        return out;
    }

    private static JSONArray media(JSONObject status) {
        JSONArray out = new JSONArray();
        JSONObject media = status.optJSONObject("media");
        JSONArray all = media == null ? null : media.optJSONArray("all");
        if (all == null) {
            return out;
        }

        for (int i = 0; i < all.length(); i++) {
            JSONObject item = all.optJSONObject(i);
            if (item == null) {
                continue;
            }
            String type = item.optString("type", "");
            try {
                JSONObject entry = new JSONObject();
                if ("photo".equals(type)) {
                    entry.put("kind", "photo");
                    entry.put("url", item.optString("url", "").replace("?name=orig", "?name=medium"));
                } else if ("video".equals(type) || "gif".equals(type)) {
                    entry.put("kind", "video");
                    entry.put("url", videoUrl(item));
                    entry.put("poster", item.optString("thumbnail_url", ""));
                } else {
                    continue;
                }
                entry.put("alt", item.optString("altText", ""));
                // Lets the page reserve the box before the bytes arrive.
                int width = item.optInt("width", 0);
                int height = item.optInt("height", 0);
                if (width > 0 && height > 0) {
                    entry.put("width", width);
                    entry.put("height", height);
                }
                out.put(entry);
            } catch (Exception ignored) {
                // One unreadable attachment should not hide the rest of the post.
            }
        }
        return out;
    }

    /** Smallest mp4 variant that is still watchable on a phone. */
    private static String videoUrl(JSONObject item) {
        String fallback = item.optString("url", "");
        JSONArray formats = item.optJSONArray("formats");
        if (formats == null) {
            return fallback;
        }

        String chosen = null;
        long chosenBitrate = Long.MAX_VALUE;
        for (int i = 0; i < formats.length(); i++) {
            JSONObject format = formats.optJSONObject(i);
            if (format == null || !"mp4".equals(format.optString("container"))) {
                continue;
            }
            long bitrate = format.optLong("bitrate", 0);
            if (bitrate >= 500_000 && bitrate < chosenBitrate) {
                chosen = format.optString("url", "");
                chosenBitrate = bitrate;
            }
        }
        return chosen == null || chosen.isEmpty() ? fallback : chosen;
    }

    private static Object poll(JSONObject status) throws Exception {
        JSONObject poll = status.optJSONObject("poll");
        if (poll == null) {
            return JSONObject.NULL;
        }

        JSONArray choices = new JSONArray();
        JSONArray raw = poll.optJSONArray("choices");
        if (raw != null) {
            for (int i = 0; i < raw.length(); i++) {
                JSONObject choice = raw.optJSONObject(i);
                if (choice == null) {
                    continue;
                }
                JSONObject entry = new JSONObject();
                entry.put("label", choice.optString("label", ""));
                entry.put("count", choice.optInt("count", 0));
                entry.put("percentage", choice.optDouble("percentage", 0));
                choices.put(entry);
            }
        }

        JSONObject out = new JSONObject();
        out.put("choices", choices);
        out.put("totalVotes", poll.optInt("total_votes", 0));
        out.put("endsAt", poll.optString("ends_at", ""));
        out.put("timeLeft", poll.optString("time_left_en", ""));
        return out;
    }

    private static JSONArray replies(JSONObject conversation) {
        JSONArray out = new JSONArray();
        JSONArray list = conversation == null ? null : conversation.optJSONArray("replies");
        if (list == null) {
            return out;
        }

        for (int i = 0; i < list.length() && out.length() < MAX_REPLIES; i++) {
            JSONObject reply = list.optJSONObject(i);
            if (reply == null) {
                continue;
            }
            try {
                out.put(livePost(reply, true));
            } catch (Exception ignored) {
                // Skip a reply rather than failing the whole post.
            }
        }
        return out;
    }

    /** Text and author only, flagged so the view can explain what is missing. */
    private static String fromEmbed(String id, JSONObject embed) {
        try {
            String html = embed.optString("html", "");
            String text = paragraph(html);
            if (text == null || text.isEmpty()) {
                return failure("That post could not be read.");
            }

            JSONObject author = new JSONObject();
            String handle = handleFrom(embed.optString("author_url", ""));
            author.put("handle", handle);
            author.put("name", embed.optString("author_name", "").trim());
            author.put("avatar", "");
            author.put("verified", false);
            author.put("followers", 0);
            author.put("bio", "");

            JSONObject post = new JSONObject();
            post.put("id", id);
            post.put("url", handle.isEmpty()
                    ? "https://x.com/i/status/" + id
                    : "https://x.com/" + handle + "/status/" + id);
            post.put("text", text);
            post.put("timestamp", 0);
            post.put("dateLabel", dateLabel(html));
            post.put("author", author);
            post.put("media", new JSONArray());
            post.put("poll", JSONObject.NULL);
            post.put("quote", JSONObject.NULL);
            post.put("sensitive", false);

            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("post", post);
            out.put("thread", new JSONArray());
            out.put("replies", new JSONArray());
            out.put("cursor", "");
            out.put("fallback", true);
            return out.toString();
        } catch (Exception e) {
            Log.w(TAG, "could not read embed for " + id, e);
            return failure("That post could not be read.");
        }
    }

    private static String failure(String message) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", false);
            out.put("error", message);
            return out.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"That post could not be read.\"}";
        }
    }

    /** "5 Dec 2026, 14:03" in the reader's own timezone. */
    private static String label(long seconds) {
        if (seconds <= 0) {
            return "";
        }
        SimpleDateFormat format = new SimpleDateFormat("d MMM yyyy, HH:mm", Locale.US);
        format.setTimeZone(TimeZone.getDefault());
        return format.format(new Date(seconds * 1000L));
    }

    private static String handleFrom(String authorUrl) {
        if (authorUrl == null || authorUrl.isEmpty()) {
            return "";
        }
        int slash = authorUrl.lastIndexOf('/');
        String handle = slash >= 0 ? authorUrl.substring(slash + 1) : authorUrl;
        return handle.replace("@", "").trim();
    }

    /** Text of the {@code <p>} inside the oEmbed blockquote. */
    private static String paragraph(String html) {
        int start = html.indexOf("<p");
        if (start < 0) {
            return null;
        }
        int open = html.indexOf('>', start);
        if (open < 0) {
            return null;
        }
        int end = html.indexOf("</p>", open);
        if (end < 0) {
            return null;
        }
        return decode(html.substring(open + 1, end));
    }

    /** The post date shown in the trailing anchor of the oEmbed HTML. */
    private static String dateLabel(String html) {
        int end = html.lastIndexOf("</a>");
        if (end < 0) {
            return "";
        }
        int start = html.lastIndexOf("<a", end);
        if (start < 0) {
            return "";
        }
        int open = html.indexOf('>', start);
        if (open < 0 || open > end) {
            return "";
        }
        return decode(html.substring(open + 1, end));
    }

    private static String decode(String raw) {
        String value = raw.replaceAll("(?i)<br\\s*/?>", "\n");
        value = TAGS.matcher(value).replaceAll("");
        return entities(value).trim();
    }

    private static String entities(String value) {
        Matcher numeric = NUMERIC_ENTITY.matcher(value);
        StringBuffer buffer = new StringBuffer();
        while (numeric.find()) {
            String replacement;
            try {
                int codePoint = numeric.group(1).isEmpty()
                        ? Integer.parseInt(numeric.group(2))
                        : Integer.parseInt(numeric.group(2), 16);
                replacement = new String(Character.toChars(codePoint));
            } catch (RuntimeException e) {
                replacement = numeric.group(0);
            }
            numeric.appendReplacement(buffer, Matcher.quoteReplacement(replacement));
        }
        numeric.appendTail(buffer);

        return buffer.toString()
                .replace("&quot;", "\"")
                .replace("&apos;", "'")
                .replace("&#39;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&nbsp;", " ")
                .replace("&mdash;", "\u2014")
                .replace("&ndash;", "\u2013")
                .replace("&hellip;", "\u2026")
                .replace("&rsquo;", "\u2019")
                .replace("&lsquo;", "\u2018")
                .replace("&ldquo;", "\u201c")
                .replace("&rdquo;", "\u201d")
                .replace("&amp;", "&");
    }

    /** X's public embed payload, or null when it refuses the post. */
    private static JSONObject embed(String id) {
        try {
            String target = URLEncoder.encode("https://x.com/i/status/" + id, "UTF-8");
            String body = Mirror.getRaw(OEMBED + target);
            if (body == null || !body.trim().startsWith("{")) {
                return null;
            }
            return new JSONObject(body);
        } catch (Exception e) {
            Log.w(TAG, "embed lookup failed for " + id, e);
            return null;
        }
    }
}

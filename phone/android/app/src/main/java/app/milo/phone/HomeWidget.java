package app.milo.phone;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Date;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Milo's widgets on the home screen. What they show comes ready from phone/src/homeScreen.ts; here it is only drawn, in
 * the colours of the user's theme. Each kind is a class of its own, because Android lists them by class.
 */
public abstract class HomeWidget extends AppWidgetProvider {

    public static class Milo extends HomeWidget {}
    public static class Agents extends HomeWidget {}
    public static class Usage extends HomeWidget {}
    public static class Projects extends HomeWidget {}
    public static class GitHub extends HomeWidget {}

    static final String[] KINDS = { "milo", "agents", "usage", "projects", "github" };
    private static final Class<?>[] CLASSES = { Milo.class, Agents.class, Usage.class, Projects.class, GitHub.class };
    private static final int[] NAMES = { R.string.widget_milo, R.string.widget_agents, R.string.widget_usage, R.string.widget_projects, R.string.widget_github };
    private static final int[] ICONS = { 0, R.drawable.widget_agents, R.drawable.widget_usage, R.drawable.widget_projects, R.drawable.widget_github };
    private static final String LOOK_AGAIN = "app.milo.phone.LOOK_AGAIN";
    /** What the head of a widget and one row in it take, in dp. */
    private static final int HEAD = 54, ROW = 46;

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (!LOOK_AGAIN.equals(intent.getAction())) return;
        WidgetJob.soon(context);
        draw(context, true);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, false);
        WidgetJob.plan(context);
        // Just added: do not leave it empty until the next round.
        WidgetJob.soon(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, false);
    }

    @Override
    public void onDisabled(Context context) {
        if (placed(context).length() == 0 && !new WidgetStore(context).newsOn()) WidgetJob.stop(context);
    }

    static ComponentName component(Context context, String kind) {
        for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(kind)) return new ComponentName(context, CLASSES[i]);
        return null;
    }

    static JSONArray placed(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        JSONArray kinds = new JSONArray();
        for (String kind : KINDS) if (manager.getAppWidgetIds(component(context, kind)).length > 0) kinds.put(kind);
        return kinds;
    }

    static void draw(Context context, boolean looking) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        WidgetStore store = new WidgetStore(context);
        for (int i = 0; i < KINDS.length; i++) {
            for (int id : manager.getAppWidgetIds(component(context, KINDS[i]))) {
                Bundle size = manager.getAppWidgetOptions(id);
                int wide = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
                int high = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110);
                try {
                    manager.updateAppWidget(id, i == 0 ? milo(context, store, looking) : list(context, store, i, wide, high, looking));
                } catch (Exception e) {
                    // One that cannot be drawn keeps what it showed.
                }
            }
        }
    }

    private static RemoteViews milo(Context context, WidgetStore store, boolean looking) {
        JSONObject data = store.widget("milo"), look = store.look();
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.widget_milo);
        view.setInt(R.id.ground, "setColorFilter", colour(look, "ground", "#1b211d"));
        view.setInt(R.id.new_ground, "setColorFilter", colour(look, "accent", "#6ebe8a"));
        view.setTextColor(R.id.new_sign, readable(colour(look, "accent", "#6ebe8a")));
        boolean asks = data != null && data.optBoolean("asks");
        Bitmap milo = picture(look.optString(asks ? "miloAsks" : "milo"));
        if (milo != null) view.setImageViewBitmap(R.id.milo, milo);
        view.setTextViewText(R.id.title, data == null ? context.getString(R.string.widget_open) : data.optString("text"));
        view.setTextColor(R.id.title, asks ? colour(look, "low", "#e0635c") : colour(look, "text", "#e9efe9"));
        view.setTextViewText(R.id.time, time(context, store, data, looking));
        view.setTextColor(R.id.time, colour(look, "quiet", "#98a49b"));
        view.setOnClickPendingIntent(R.id.time, again(context));
        view.setOnClickPendingIntent(android.R.id.background, open(context, data == null ? "" : data.optString("go")));
        view.setOnClickPendingIntent(R.id.new_chat, open(context, "milo://open/start"));
        return view;
    }

    private static RemoteViews list(Context context, WidgetStore store, int kind, int wide, int high, boolean looking) throws Exception {
        JSONObject data = store.widget(KINDS[kind]), look = store.look();
        int text = colour(look, "text", "#e9efe9"), quiet = colour(look, "quiet", "#98a49b"), low = colour(look, "low", "#e0635c");
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.widget);
        view.setInt(R.id.ground, "setColorFilter", colour(look, "ground", "#1b211d"));
        view.setImageViewResource(R.id.icon, ICONS[kind]);
        view.setInt(R.id.icon, "setColorFilter", quiet);
        view.setTextViewText(R.id.title, data != null && data.has("days") ? data.optString("text") : context.getString(NAMES[kind]));
        view.setTextColor(R.id.title, text);
        view.setTextViewText(R.id.time, time(context, store, data, looking));
        view.setTextColor(R.id.time, quiet);
        view.setOnClickPendingIntent(R.id.time, again(context));
        view.setOnClickPendingIntent(android.R.id.background, open(context, data == null ? "" : data.optString("go", "milo://open/home")));
        view.removeAllViews(R.id.body);
        if (data != null && data.has("days")) {
            RemoteViews graph = new RemoteViews(context.getPackageName(), R.layout.widget_graph);
            graph.setImageViewBitmap(R.id.graph, graph(context, data.optString("days"), look, wide - 28, high - HEAD - 34));
            graph.setTextViewText(R.id.small, data.optString("small"));
            graph.setTextColor(R.id.small, quiet);
            view.addView(R.id.body, graph);
            return view;
        }
        JSONArray rows = data == null ? null : data.optJSONArray("rows");
        if (rows == null || rows.length() == 0) {
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
            // Milo filled the others, so only the computer's sign-in can be missing.
            row.setTextViewText(R.id.text, data == null ? context.getString(look.has("ground") && KINDS[kind].equals("github") ? R.string.widget_github_open : R.string.widget_open) : data.optString("small"));
            row.setTextColor(R.id.text, quiet);
            view.addView(R.id.body, row);
            return view;
        }
        boolean bars = rows.getJSONObject(0).has("part");
        int room = Math.max(1, (high - HEAD) / (bars ? ROW + 8 : ROW));
        for (int i = 0; i < Math.min(room, rows.length()); i++) {
            JSONObject one = rows.getJSONObject(i);
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
            row.setTextViewText(R.id.text, one.optString("text"));
            row.setTextColor(R.id.text, text);
            if (one.has("tag")) {
                row.setViewVisibility(R.id.tag, View.VISIBLE);
                row.setTextViewText(R.id.tag, one.optString("tag"));
                row.setTextColor(R.id.tag, one.optBoolean("low") ? low : quiet);
            }
            if (one.has("small")) {
                row.setViewVisibility(R.id.small, View.VISIBLE);
                row.setTextViewText(R.id.small, one.optString("small"));
                row.setTextColor(R.id.small, quiet);
            }
            if (one.has("part")) {
                row.setViewVisibility(R.id.bar, View.VISIBLE);
                row.setImageViewBitmap(R.id.bar, bar(context, one.optInt("part"), wide - 28, colour(look, "none", "#2a312c"), one.optBoolean("low") ? low : colour(look, "accent", "#6ebe8a")));
            }
            if (one.has("go")) row.setOnClickPendingIntent(R.id.row, open(context, one.optString("go")));
            view.addView(R.id.body, row);
        }
        return view;
    }

    /** When this was so. A widget that could not look for a while says from which day it is. */
    private static String time(Context context, WidgetStore store, JSONObject data, boolean looking) {
        if (looking) return context.getString(R.string.widget_looking);
        long at = data == null ? 0 : data.optLong("at");
        if (at == 0) return "";
        Date then = new Date(at);
        String clock = DateFormat.getTimeFormat(context).format(then);
        return System.currentTimeMillis() - at < 20 * 3600_000L ? clock : DateFormat.format("d MMM", then) + ", " + clock;
    }

    static PendingIntent open(Context context, String place) {
        // Only Milo's own places, and always Milo itself.
        Uri to = Uri.parse(place.startsWith("milo://open/") ? place : "milo://open/home");
        Intent intent = new Intent(Intent.ACTION_VIEW, to, context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent again(Context context) {
        return PendingIntent.getBroadcast(context, 0, new Intent(LOOK_AGAIN, null, context, Milo.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int colour(JSONObject look, String name, String otherwise) {
        try {
            return Color.parseColor(look.optString(name, otherwise));
        } catch (IllegalArgumentException e) {
            return Color.parseColor(otherwise);
        }
    }

    private static int readable(int ground) {
        return Color.luminance(ground) > 0.35 ? Color.parseColor("#101411") : Color.WHITE;
    }

    private static Bitmap picture(String base64) {
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            return bytes.length == 0 ? null : BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static Bitmap bar(Context context, int part, int wide, int ground, int full) {
        float dp = context.getResources().getDisplayMetrics().density;
        int w = Math.max(1, Math.round(Math.max(60, wide) * dp)), h = Math.max(2, Math.round(6 * dp));
        Bitmap map = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(map);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(ground);
        canvas.drawRoundRect(0, 0, w, h, h / 2f, h / 2f, paint);
        paint.setColor(full);
        if (part > 0) canvas.drawRoundRect(0, 0, Math.max(h, w * Math.min(100, part) / 100f), h, h / 2f, h / 2f, paint);
        return map;
    }

    /** As many weeks as fit, up to today. */
    private static Bitmap graph(Context context, String days, JSONObject look, int wide, int high) {
        float dp = context.getResources().getDisplayMetrics().density;
        int none = colour(look, "none", "#2a312c"), full = colour(look, "accent", "#6ebe8a");
        int all = Math.max(1, days.length() / 7);
        float step = Math.min(18, Math.max(8, Math.max(56, high) / 7f));
        int weeks = Math.max(1, Math.min(all, (int) (Math.max(80, wide) / step)));
        // The year is shorter than the widget is wide: larger days.
        step = Math.min(Math.max(step, (float) Math.max(80, wide) / weeks), Math.max(56, high) / 7f + 0.5f);
        Bitmap map = Bitmap.createBitmap(Math.max(1, Math.round(weeks * step * dp)), Math.max(1, Math.round(7 * step * dp)), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(map);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        float size = (step - 2.5f) * dp;
        for (int x = 0; x < weeks; x++) for (int y = 0; y < 7; y++) {
            char level = days.charAt((all - weeks + x) * 7 + y);
            if (level < '0' || level > '4') continue;
            paint.setColor(level == '0' ? none : mix(none, full, new float[] { 0.34f, 0.56f, 0.78f, 1 }[level - '1']));
            canvas.drawRoundRect(x * step * dp, y * step * dp, x * step * dp + size, y * step * dp + size, 2.5f * dp, 2.5f * dp, paint);
        }
        return map;
    }

    private static int mix(int a, int b, float part) {
        return Color.rgb(Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * part), Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * part), Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * part));
    }
}

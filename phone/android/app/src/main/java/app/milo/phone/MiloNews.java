package app.milo.phone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notifications about agents, videos and routines. What is new, and how much of it is said, comes ready from phone/src/tidings.ts; here it is
 * only shown. While Milo is closed WidgetJob asks the computer now and then.
 */
@CapacitorPlugin(name = "MiloNews", permissions = @Permission(alias = MiloNews.TELL, strings = { "android.permission.POST_NOTIFICATIONS" }))
public class MiloNews extends Plugin {

    static final String TELL = "tell";
    private static final String CHANNEL = "routines";
    private static final String SILENT = "silent";

    @PluginMethod
    public void state(PluginCall call) {
        call.resolve(now());
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        // Android asks from version 13 on. Before that an app may notify until the user says otherwise.
        if (on && Build.VERSION.SDK_INT >= 33 && getPermissionState(TELL) != PermissionState.GRANTED) requestPermissionForAlias(TELL, call, "answered");
        else keep(call, on);
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        keep(call, Boolean.TRUE.equals(call.getBoolean("on", false)));
    }

    private void keep(PluginCall call, boolean wanted) {
        Context context = getContext();
        boolean on = wanted && allowed(context);
        try {
            WidgetStore store = new WidgetStore(context);
            if (on) store.saveLink(call.getString("link", ""));
            store.saveNews(on, Boolean.TRUE.equals(call.getBoolean("words", false)), on ? null : "");
        } catch (Exception e) {
            call.reject("The notifications could not be changed.", e);
            return;
        }
        if (on) {
            WidgetJob.plan(context);
        } else {
            clear(context);
            if (HomeWidget.placed(context).length() == 0) WidgetJob.stop(context);
        }
        call.resolve(now());
    }

    @PluginMethod
    public void tell(PluginCall call) {
        try {
            WidgetStore store = new WidgetStore(getContext());
            String link = call.getString("link", "");
            if (!link.isEmpty()) store.saveLink(link);
            store.keepNews(call.getString("kept", ""));
            if (Boolean.TRUE.equals(call.getBoolean("clear", false))) clear(getContext());
            else show(getContext(), call.getArray("show", new JSArray()), call.getArray("gone", new JSArray()));
            call.resolve();
        } catch (Exception e) {
            call.reject("The notification could not be shown.", e);
        }
    }

    private JSObject now() {
        WidgetStore store = new WidgetStore(getContext());
        JSObject state = new JSObject();
        state.put("on", store.newsOn());
        state.put("words", store.newsWords());
        state.put("kept", store.newsKept());
        state.put("allowed", allowed(getContext()));
        return state;
    }

    private static NotificationManager notes(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    static boolean allowed(Context context) {
        return notes(context).areNotificationsEnabled();
    }

    static void clear(Context context) {
        notes(context).cancelAll();
    }

    static void show(Context context, JSONArray show, JSONArray gone) throws JSONException {
        NotificationManager notes = notes(context);
        for (int i = 0; i < gone.length(); i++) notes.cancel(gone.getString(i), 1);
        if (show.length() == 0) return;
        notes.createNotificationChannel(new NotificationChannel(CHANNEL, context.getString(R.string.news_routines), NotificationManager.IMPORTANCE_DEFAULT));
        notes.createNotificationChannel(new NotificationChannel(SILENT, context.getString(R.string.news_silent), NotificationManager.IMPORTANCE_LOW));
        for (int i = 0; i < show.length(); i++) {
            JSONObject one = show.getJSONObject(i);
            String text = one.optString("text");
            // The words are already as plain as the user wants them, so the lock screen may show them.
            Notification note = new Notification.Builder(context, one.optBoolean("silent") ? SILENT : CHANNEL)
                .setSmallIcon(R.drawable.milo_one_colour).setContentTitle(one.optString("title")).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(HomeWidget.open(context, one.optString("go"))).setAutoCancel(true).setOnlyAlertOnce(true).build();
            notes.notify(one.optString("id"), 1, note);
        }
    }
}

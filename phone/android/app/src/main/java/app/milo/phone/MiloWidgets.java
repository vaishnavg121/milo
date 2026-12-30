package app.milo.phone;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The app's side of the widgets on the home screen (phone/src/homeScreenApp.ts). */
@CapacitorPlugin(name = "MiloWidgets")
public class MiloWidgets extends Plugin {

    static volatile boolean inFront = false;

    @PluginMethod
    public void state(PluginCall call) {
        JSObject state = new JSObject();
        state.put("kinds", HomeWidget.placed(getContext()));
        state.put("canAdd", AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported());
        call.resolve(state);
    }

    /** Android asks the user where it may stand. */
    @PluginMethod
    public void add(PluginCall call) {
        ComponentName widget = HomeWidget.component(getContext(), call.getString("kind", ""));
        if (widget != null && AppWidgetManager.getInstance(getContext()).requestPinAppWidget(widget, null, null)) call.resolve();
        else call.reject("Your home screen does not take it from here. Hold an empty place on it, choose Widgets, and look for Milo.");
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            WidgetStore store = new WidgetStore(getContext());
            store.saveLink(call.getString("link", ""));
            store.save(call.getObject("data", new JSObject()), call.getObject("look"));
            HomeWidget.draw(getContext(), false);
            WidgetJob.plan(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("The widgets could not be changed.", e);
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        new WidgetStore(getContext()).clear();
        MiloNews.clear(getContext());
        HomeWidget.draw(getContext(), false);
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        inFront = true;
    }

    @Override
    protected void handleOnPause() {
        inFront = false;
    }

    @Override
    protected void handleOnDestroy() {
        inFront = false;
    }
}

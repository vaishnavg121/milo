package app.milo.phone;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Whether this phone can reach the computer on the own network, and what is in the way. Since Android 17 an app has to ask
 * before it may; without that permission every connection there just gets no answer.
 */
@CapacitorPlugin(name = "MiloNetwork", permissions = @Permission(alias = MiloNetwork.LOCAL, strings = { "android.permission.ACCESS_LOCAL_NETWORK" }))
public class MiloNetwork extends Plugin {

    static final String LOCAL = "local";
    private static final int ASKS_SINCE = 37;
    private static final int WAIT_MS = 3000;
    private final ExecutorService work = Executors.newCachedThreadPool();

    @PluginMethod
    public void check(PluginCall call) {
        call.resolve(now());
    }

    /** Android's own question. It does not come again after the user refused twice; then only the settings help. */
    @PluginMethod
    public void allow(PluginCall call) {
        if (allowed()) call.resolve(now());
        else requestPermissionForAlias(LOCAL, call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        call.resolve(now());
    }

    @PluginMethod
    public void settings(PluginCall call) {
        Intent page = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        getContext().startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }

    /** `open`: something listens there. `closed`: the computer answers, but nothing listens. `silent`: no answer at all. */
    @PluginMethod
    public void probe(PluginCall call) {
        JSArray addresses = call.getArray("addresses", new JSArray());
        work.execute(() -> {
            try {
                List<Future<String>> tries = new ArrayList<>();
                for (Object address : addresses.toList()) tries.add(work.submit(() -> knock(String.valueOf(address))));
                String best = "silent";
                for (Future<String> one : tries) {
                    String found = one.get();
                    if (found.equals("open") || best.equals("silent")) best = found;
                }
                JSObject answer = new JSObject();
                answer.put("reach", best);
                call.resolve(answer);
            } catch (Exception e) {
                call.reject("The network could not be checked.", e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        work.shutdownNow();
    }

    private static String knock(String address) {
        int colon = address.lastIndexOf(':');
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(address.substring(0, colon), Integer.parseInt(address.substring(colon + 1))), WAIT_MS);
            return "open";
        } catch (ConnectException e) {
            // "No route" also comes as this, and says that nobody is there.
            return String.valueOf(e.getMessage()).contains("ECONNREFUSED") ? "closed" : "silent";
        } catch (Exception e) {
            return "silent";
        }
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < ASKS_SINCE || getPermissionState(LOCAL) == PermissionState.GRANTED;
    }

    private JSObject now() {
        ConnectivityManager networks = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        Network active = networks.getActiveNetwork();
        NetworkCapabilities is = active == null ? null : networks.getNetworkCapabilities(active);
        JSObject now = new JSObject();
        now.put("allowed", allowed());
        now.put("mobile", is != null && is.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) && !is.hasTransport(NetworkCapabilities.TRANSPORT_WIFI));
        now.put("vpn", is != null && is.hasTransport(NetworkCapabilities.TRANSPORT_VPN));
        return now;
    }
}

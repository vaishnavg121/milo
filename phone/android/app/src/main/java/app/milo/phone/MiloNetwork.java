package app.milo.phone;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.net.ConnectException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketException;
import java.util.ArrayList;
import java.util.Collections;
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
    private static final int FIND_MS = 2000;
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

    /** One question to everyone on this phone's networks, its own hotspot included, and who answered. */
    @PluginMethod
    public void find(PluginCall call) {
        int port = call.getInt("port", 0);
        byte[] question = Base64.decode(call.getString("question", ""), Base64.DEFAULT);
        if (port < 1 || port > 65535 || question.length == 0 || question.length > 64) {
            call.reject("Not a question.");
            return;
        }
        work.execute(() -> {
            JSArray answers = new JSArray();
            try (DatagramSocket socket = new DatagramSocket()) {
                socket.setBroadcast(true);
                for (InetAddress everyone : broadcasts()) {
                    try {
                        socket.send(new DatagramPacket(question, question.length, everyone, port));
                    } catch (IOException e) {
                        // One of the networks does not take it. The others may.
                    }
                }
                long end = System.nanoTime() + FIND_MS * 1_000_000L;
                byte[] room = new byte[64];
                for (long left; answers.length() < 16 && (left = (end - System.nanoTime()) / 1_000_000L) > 0; ) {
                    socket.setSoTimeout((int) left);
                    DatagramPacket packet = new DatagramPacket(room, room.length);
                    socket.receive(packet);
                    JSObject answer = new JSObject();
                    answer.put("address", packet.getAddress().getHostAddress());
                    answer.put("bytes", Base64.encodeToString(room, 0, packet.getLength(), Base64.NO_WRAP));
                    answers.put(answer);
                }
            } catch (IOException e) {
                // The time is over, or there is no network.
            }
            JSObject found = new JSObject();
            found.put("answers", answers);
            call.resolve(found);
        });
    }

    private static List<InetAddress> broadcasts() throws SocketException {
        List<InetAddress> all = new ArrayList<>();
        for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!network.isUp() || network.isLoopback()) continue;
            for (InterfaceAddress address : network.getInterfaceAddresses()) if (address.getBroadcast() != null) all.add(address.getBroadcast());
        }
        return all;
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

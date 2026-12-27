package app.milo.phone;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Fetches a newer Milo from its releases page and hands it to Android, which asks the user and compares the keys itself. */
@CapacitorPlugin(name = "MiloUpdate")
public class MiloUpdate extends Plugin {

    private static final String FROM = "https://github.com/vaishnavg121/milo/releases/download/phone-v";
    private static final long LARGEST = 200_000_000L;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    /** The checksum of the file that was downloaded and found right. */
    private volatile String checked;

    @PluginMethod
    public void me(PluginCall call) {
        try {
            PackageManager packages = getContext().getPackageManager();
            String name = getContext().getPackageName();
            JSObject me = new JSObject();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = packages.getPackageInfo(name, PackageManager.GET_SIGNING_CERTIFICATES);
                me.put("build", info.getLongVersionCode());
                me.put("key", fingerprint(info.signingInfo.getApkContentsSigners()));
            } else {
                PackageInfo info = packages.getPackageInfo(name, PackageManager.GET_SIGNATURES);
                me.put("build", info.versionCode);
                me.put("key", fingerprint(info.signatures));
            }
            call.resolve(me);
        } catch (Exception e) {
            call.reject("This version could not be read.", e);
        }
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        String sha256 = call.getString("sha256", "");
        if (!url.startsWith(FROM) || url.contains("..") || sha256.length() != 64) {
            call.reject("This is not a file of Milo.");
            return;
        }
        checked = null;
        work.execute(() -> {
            try {
                fetch(url);
                if (!sha256.equals(sumOf(file()))) throw new IOException("The checksum is wrong.");
                checked = sha256;
                call.resolve();
            } catch (Exception e) {
                file().delete();
                call.reject("The download did not work.", e);
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        work.execute(() -> {
            try {
                // It may have been waiting, so it is compared once more.
                if (checked == null || !checked.equals(sumOf(file()))) throw new IOException("The file was changed.");
                boolean allowed = getContext().getPackageManager().canRequestPackageInstalls();
                Intent next;
                if (allowed) {
                    Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file());
                    next = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else {
                    next = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                }
                getContext().startActivity(next.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                JSObject answer = new JSObject();
                answer.put("allowed", allowed);
                call.resolve(answer);
            } catch (Exception e) {
                call.reject("The new version could not be opened.", e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        work.shutdownNow();
    }

    private File file() {
        return new File(new File(getContext().getCacheDir(), "update"), "Milo-phone.apk");
    }

    private void fetch(String url) throws IOException {
        File file = file();
        file.getParentFile().mkdirs();
        HttpURLConnection line = (HttpURLConnection) new URL(url).openConnection();
        line.setConnectTimeout(20_000);
        line.setReadTimeout(30_000);
        try {
            if (line.getResponseCode() != 200) throw new IOException("Answer " + line.getResponseCode());
            try (InputStream in = line.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                byte[] part = new byte[65_536];
                long done = 0;
                long told = 0;
                for (int n; (n = in.read(part)) > 0; ) {
                    out.write(part, 0, n);
                    done += n;
                    if (done > LARGEST) throw new IOException("Too large.");
                    if (done - told > 250_000) {
                        told = done;
                        JSObject progress = new JSObject();
                        progress.put("done", done);
                        notifyListeners("progress", progress);
                    }
                }
            }
        } finally {
            line.disconnect();
        }
    }

    private static String sumOf(File file) throws Exception {
        MessageDigest sum = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] part = new byte[65_536];
            for (int n; (n = in.read(part)) > 0; ) sum.update(part, 0, n);
        }
        return hex(sum.digest());
    }

    private static String fingerprint(Signature[] signatures) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray()));
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte b : bytes) text.append(String.format("%02x", b));
        return text.toString();
    }
}

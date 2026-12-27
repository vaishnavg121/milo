package app.milo.phone;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.MimeTypeMap;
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
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Files from the computer: put together in the app's own cache, then saved into Downloads, opened or shared as the user asks. */
@CapacitorPlugin(name = "MiloFiles")
public class MiloFiles extends Plugin {

    private static final long KEEP_MS = 24L * 60 * 60 * 1000;
    private static final long LARGEST = 210_000_000L;
    private final ExecutorService work = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void begin(PluginCall call) {
        String name = clean(call.getString("name", ""));
        run(call, () -> {
            tidy();
            String id = UUID.randomUUID().toString();
            File folder = new File(root(), id);
            if (!folder.mkdirs() || !new File(folder, name).createNewFile()) throw new IOException("No room.");
            JSObject answer = new JSObject();
            answer.put("id", id);
            call.resolve(answer);
        });
    }

    @PluginMethod
    public void add(PluginCall call) {
        String data = call.getString("data", "");
        run(call, () -> {
            File file = file(call);
            byte[] part = Base64.decode(data, Base64.DEFAULT);
            if (file.length() + part.length > LARGEST) throw new IOException("Too large.");
            try (OutputStream out = new FileOutputStream(file, true)) {
                out.write(part);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        run(call, () -> {
            File file = file(call);
            JSObject answer = new JSObject();
            answer.put("saved", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) toDownloads(file);
            call.resolve(answer);
        });
    }

    @PluginMethod
    public void open(PluginCall call) {
        run(call, () -> {
            File file = file(call);
            JSObject answer = new JSObject();
            try {
                Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri(file), type(file));
                getContext().startActivity(view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                answer.put("opened", true);
            } catch (ActivityNotFoundException e) {
                answer.put("opened", false);
            }
            call.resolve(answer);
        });
    }

    @PluginMethod
    public void share(PluginCall call) {
        run(call, () -> {
            File file = file(call);
            Uri uri = uri(file);
            Intent send = new Intent(Intent.ACTION_SEND).setType(type(file)).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            // The chooser passes the permission on only for what is in its clip.
            send.setClipData(android.content.ClipData.newRawUri(file.getName(), uri));
            getContext().startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        work.shutdownNow();
    }

    private interface Step {
        void go() throws Exception;
    }

    private void run(PluginCall call, Step step) {
        work.execute(() -> {
            try {
                step.go();
            } catch (Exception e) {
                call.reject("This phone could not keep the file. Check that it has free space.", e);
            }
        });
    }

    private void toDownloads(File file) throws IOException {
        ContentResolver content = getContext().getContentResolver();
        ContentValues entry = new ContentValues();
        entry.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
        entry.put(MediaStore.MediaColumns.MIME_TYPE, type(file));
        entry.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        // Nobody sees it before it is whole.
        entry.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri place = content.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, entry);
        if (place == null) throw new IOException("No place in Downloads.");
        try {
            try (InputStream in = new FileInputStream(file); OutputStream out = content.openOutputStream(place)) {
                if (out == null) throw new IOException("Downloads cannot be written.");
                byte[] part = new byte[65_536];
                for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            content.update(place, done, null, null);
        } catch (IOException | RuntimeException e) {
            content.delete(place, null, null);
            throw e;
        }
    }

    private File root() {
        return new File(getContext().getCacheDir(), "files");
    }

    /** The one file in the folder that `begin` made. An id that is not one of ours leads nowhere. */
    private File file(PluginCall call) throws IOException {
        File[] inside = new File(root(), UUID.fromString(call.getString("id", "")).toString()).listFiles();
        if (inside == null || inside.length != 1) throw new IOException("The file is gone.");
        return inside[0];
    }

    private Uri uri(File file) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
    }

    private static String type(File file) {
        String name = file.getName();
        String end = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(end);
        return type != null ? type : "application/octet-stream";
    }

    private static String clean(String name) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safe.length() > 120) safe = safe.substring(safe.length() - 120);
        return safe.isEmpty() || safe.equals(".") || safe.equals("..") ? "file" : safe;
    }

    private void tidy() {
        File[] old = root().listFiles();
        if (old == null) return;
        for (File folder : old) {
            if (System.currentTimeMillis() - folder.lastModified() < KEEP_MS) continue;
            File[] inside = folder.listFiles();
            if (inside != null) for (File f : inside) f.delete();
            folder.delete();
        }
    }
}

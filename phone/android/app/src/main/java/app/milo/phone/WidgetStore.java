package app.milo.phone;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.security.KeyStore;
import java.util.Iterator;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widgets showed last, in Milo's own storage, and what is needed to ask the computer again. The latter is
 * encrypted with a key that cannot leave the phone. The app is kept out of backups as a whole.
 */
final class WidgetStore {

    private static final String ALIAS = "app.milo.phone.widgets";
    private final SharedPreferences kept;

    WidgetStore(Context context) {
        kept = context.getSharedPreferences("milo.widgets", Context.MODE_PRIVATE);
    }

    JSONObject look() {
        return read("look");
    }

    JSONObject widget(String kind) {
        return read("data").optJSONObject(kind);
    }

    /** What is not in `data` stays as it was, with its own time. */
    void save(JSONObject data, JSONObject look) throws JSONException {
        JSONObject all = read("data");
        for (Iterator<String> kinds = data.keys(); kinds.hasNext();) {
            String kind = kinds.next();
            all.put(kind, data.getJSONObject(kind).put("at", System.currentTimeMillis()));
        }
        SharedPreferences.Editor edit = kept.edit().putString("data", all.toString());
        if (look != null) edit.putString("look", look.toString());
        edit.apply();
    }

    /** Whether the user wants to hear of routines, how much may be said, and what was told already. */
    boolean newsOn() {
        return kept.getBoolean("news", false);
    }

    boolean newsWords() {
        return kept.getBoolean("newsWords", false);
    }

    String newsKept() {
        return kept.getString("newsKept", "");
    }

    void saveNews(boolean on, boolean words, String told) {
        SharedPreferences.Editor edit = kept.edit().putBoolean("news", on).putBoolean("newsWords", words);
        if (told != null) edit.putString("newsKept", told);
        edit.apply();
    }

    void keepNews(String told) {
        kept.edit().putString("newsKept", told).apply();
    }

    void clear() {
        kept.edit().clear().commit();
        try {
            store().deleteEntry(ALIAS);
        } catch (Exception e) {
            // There was none.
        }
    }

    void saveLink(String link) throws Exception {
        if (link.equals(link())) return;
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        String sealed = Base64.encodeToString(cipher.doFinal(link.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        kept.edit().putString("link", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + "." + sealed).apply();
    }

    /** Null when there is none that can be read. */
    String link() {
        String[] parts = kept.getString("link", "").split("\\.");
        if (parts.length != 2) return null;
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
            return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private JSONObject read(String name) {
        try {
            return new JSONObject(kept.getString(name, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static KeyStore store() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        return store;
    }

    private static Key key() throws Exception {
        Key key = store().getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        maker.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return maker.generateKey();
    }
}

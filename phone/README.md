# Milo on the phone

How it works and what it may do: [docs/architecture/PHONE.md](../docs/architecture/PHONE.md).

## Install file

GitHub builds it with every change here: open the newest run of **Phone app** under Actions and download **Milo-phone**. Android installs a newer file over an older one only when both are signed with the same key. That key is kept outside this repository:

1. In this folder, on Windows: `powershell -ExecutionPolicy Bypass -File new-key.ps1`. It makes the key, saves it as `Documents\Milo phone key\key.txt`, and copies it. If `key.txt` already exists, never replace it.
2. On GitHub, open Settings > Environments > `phone-release` (restricted to `main`), add the secret `MILO_PHONE_KEY`, paste, and save.
3. Keep `key.txt` private and safe, with a backup elsewhere. Without it, a later file cannot replace the installed app, and the phone has to be added again.

The `android` build job does not have access to `MILO_PHONE_KEY`. Only the `publish` job (when **Phone app** runs on `main` with **Publish** ticked) signs the APK with it, verifies the certificate SHA-256 fingerprint, and publishes the release. Regular artifact builds use a temporary key, so switching from a temporary build to the first published release needs the old app removed once (save any offline drafts first).

## Publish a version

On GitHub, open Actions > **Phone app** > Run workflow, leave the branch on `main`, tick **Publish**, and run it. A few minutes later the phone app offers the new version. This needs the secret from above.

## Work on it

```
pnpm install                 # in the main folder, for the shared screens
pnpm install --dir phone
pnpm --dir phone dev         # in a browser
pnpm --dir phone run sync    # copies the built pages into the Android project (needs Node 24)
```

Then open `phone/android` in Android Studio, or run `gradlew assembleRelease` there.

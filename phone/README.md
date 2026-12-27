# Milo on the phone

How it works and what it may do: [docs/architecture/PHONE.md](../docs/architecture/PHONE.md).

## Install file

GitHub builds it with every change here: open the newest run of **Phone app** under Actions and download **Milo-phone**. Each build has a new signing key for now, so Android asks to remove the old app before a newer one is installed; the phone is then added again.

## Work on it

```
pnpm install                 # in the main folder, for the shared screens
pnpm install --dir phone
pnpm --dir phone dev         # in a browser
pnpm --dir phone run sync    # copies the built pages into the Android project (needs Node 24)
```

Then open `phone/android` in Android Studio, or run `gradlew assembleRelease` there.

# Publishing a release

## Once

Create the signing key and keep a copy somewhere safe and offline. If it is lost,
users must uninstall before they can install a newer version.

```bash
keytool -genkeypair -v -keystore lovenotes.jks -alias lovenotes \
  -keyalg RSA -keysize 4096 -validity 10000
```

In the GitHub repository settings, under Secrets and variables, Actions, add:

| Kind | Name | Value |
|---|---|---|
| secret | `ANDROID_KEYSTORE_BASE64` | output of `base64 -w0 lovenotes.jks` |
| secret | `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| variable | `EXPO_PUBLIC_FIREBASE_API_KEY` | from the web app config |
| variable | `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | same |
| variable | `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | same |
| variable | `EXPO_PUBLIC_FIREBASE_APP_ID` | same |

The Firebase values are public identifiers that ship inside the APK. Access is
controlled by the security rules.

## Each release

```bash
git tag v1.0.0
git push origin v1.0.0
```

The workflow tests, builds, signs and publishes `LoveNotes-v1.0.0.apk`. Installed
apps offer the update the next time they start.

# Captionroom for Android

This native Java WebView opens https://caption.movictel.com/ with application ID
com.yourbrand.aitool. It uses the live website and its existing backend. The
launcher icon uses the Captionroom mint waveform. Android 10 or later is required.

## Build on Windows

Set ANDROID_HOME (or ANDROID_SDK_ROOT) and JAVA_HOME. The build uses the SDK
platform and build tools plus JDK 17. From the repository root:

```powershell
./android/build.ps1 -CreateLocalKey
adb install -r android/build/captionroom.apk
```

The first build creates a signing key outside the repository under
%LOCALAPPDATA%/CaptionroomAndroidSigning. Subsequent builds reuse that key.
The local password is protected by Windows for the current user. Keep a secure
backup of the signing credentials before distributing the APK.

For updates to a previously distributed app, use its original app signing key.
Set CAPTIONROOM_KEYSTORE, CAPTIONROOM_KEY_ALIAS, CAPTIONROOM_STORE_PASSWORD and,
if different, CAPTIONROOM_KEY_PASSWORD in the build environment. Run
./android/build.ps1 without -CreateLocalKey. Increase versionCode in
AndroidManifest.xml for release updates.

## Web flows

Same-origin navigation stays in the WebView. HTTPS and HTTP links to other
sites open in the Android browser. File inputs use the system file picker.
Direct HTTPS downloads from Captionroom go through Android Download Manager.
Browser-only blob exports and downloads that require WebView cookies still
need an app-compatible export flow.

Google sign-in opens the system browser. The current live OAuth callback
establishes its session in the browser. Returning authenticated to the
WebView requires a verified Android App Link and a server-side one-time
session handoff. Email sign-in takes place within the WebView.

## Verification

The APK signature verified using Android Build Tools 37 and JDK 17. The
Android emulator installed the APK, loaded the live homepage, opened sign-up
and returned to the homepage with Android Back. Airplane mode displayed the
offline message and Retry action. A successful Retry tap, authenticated
dashboard and session persistence, Google return, AI generation, uploads and
downloads still need end-to-end verification.

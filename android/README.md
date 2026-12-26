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

## Android 1.1

The app uses the Android document picker for web file inputs, including
extension-only accept lists. Version 1.1 is signed with the same key as 1.0.
The MySQL API can translate browser-generated captions after deployment when
GEMINI_API_KEY is configured on the server. Same-language transcription
continues to use Deepgram. Google session handoff requires separate live
backend and App Link work.

## Android 1.2 Gallery export

When Android WebView reports a trusted Captionroom MP4 blob download, the
app copies the video into MediaStore under Movies/Captionroom and publishes
it to Gallery after writing completes. No storage permission is needed.
Keep the editor open until the save confirmation appears.

## Android 1.3 Google sign-in

Google authorization runs in the system browser. The callback redirects to the
verified Captionroom App Link. If the browser keeps the return page open, tap
**Open Captionroom app**. The APK redeems a two-minute handoff bound to a
device-generated verifier and opens the dashboard using the WebView session.
The MySQL service creates its handoff table on first use. Deploy the website
association file and API before distributing this APK.

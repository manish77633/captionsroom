param([switch]$CreateLocalKey)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Run($exe, [string[]]$arguments) {
    & $exe @arguments
    if ($LASTEXITCODE -ne 0) { throw "$exe failed with exit code $LASTEXITCODE" }
}
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
if (!$sdk -or !$env:JAVA_HOME) { throw 'Set ANDROID_HOME and JAVA_HOME before building.' }
$tools = Get-ChildItem "$sdk/build-tools" -Directory | Where-Object { Test-Path "$($_.FullName)/apksigner.bat" } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
$platform = Get-ChildItem "$sdk/platforms" -Directory | Where-Object { Test-Path "$($_.FullName)/android.jar" } | Sort-Object { [version]($_.Name.Replace('android-', '') + $(if ($_.Name -notmatch '\.') { '.0' })) } -Descending | Select-Object -First 1
$jar = Join-Path $platform.FullName 'android.jar'
$bin = $tools.FullName
$local = Join-Path $env:LOCALAPPDATA 'CaptionroomAndroidSigning'
if ($CreateLocalKey) {
    if ($env:CAPTIONROOM_KEYSTORE) { throw 'An explicit signing key is already configured.' }
    New-Item -ItemType Directory -Force $local | Out-Null
    $env:CAPTIONROOM_KEYSTORE = Join-Path $local 'captionroom.p12'
    $env:CAPTIONROOM_KEY_ALIAS = 'captionroom'
    $secretPath = Join-Path $local 'password'
    if (!(Test-Path $env:CAPTIONROOM_KEYSTORE)) {
        $random = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
        ConvertTo-SecureString $random -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $secretPath
        $env:CAPTIONROOM_STORE_PASSWORD = $random
        Run "$env:JAVA_HOME/bin/keytool.exe" @('-genkeypair','-keystore',$env:CAPTIONROOM_KEYSTORE,'-storetype','PKCS12','-storepass:env','CAPTIONROOM_STORE_PASSWORD','-alias','captionroom','-keyalg','RSA','-keysize','2048','-validity','10000','-dname','CN=Captionroom')
    } else {
        $secret = Get-Content $secretPath | ConvertTo-SecureString
        $env:CAPTIONROOM_STORE_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
    }
}
if (!$env:CAPTIONROOM_KEYSTORE -or !$env:CAPTIONROOM_KEY_ALIAS -or !$env:CAPTIONROOM_STORE_PASSWORD) {
    throw 'Supply existing signing credentials in the environment, or use -CreateLocalKey for a first install.'
}
New-Item -Force -ItemType Directory build,build/classes,build/dex | Out-Null
Run "$bin/aapt2.exe" @('compile','--dir','res','-o','build/resources.zip')
Run "$bin/aapt2.exe" @('link','-I',$jar,'--manifest','AndroidManifest.xml','-o','build/resources.apk','build/resources.zip')
Run "$env:JAVA_HOME/bin/javac.exe" @('--release','8','-cp',$jar,'-d','build/classes','src/MainActivity.java')
$classFiles = @(Get-ChildItem build/classes -Recurse -Filter '*.class' | ForEach-Object FullName)
Run "$bin/d8.bat" (@('--lib',$jar,'--min-api','29','--output','build/dex') + $classFiles)
Copy-Item -Force build/resources.apk build/unsigned.apk
Push-Location build/dex
try { Run "$env:JAVA_HOME/bin/jar.exe" @('uf','../unsigned.apk','classes.dex') } finally { Pop-Location }
Run "$bin/zipalign.exe" @('-f','4','build/unsigned.apk','build/aligned.apk')
$keyPassword = if ($env:CAPTIONROOM_KEY_PASSWORD) { 'env:CAPTIONROOM_KEY_PASSWORD' } else { 'env:CAPTIONROOM_STORE_PASSWORD' }
Run "$bin/apksigner.bat" @('sign','--ks',$env:CAPTIONROOM_KEYSTORE,'--ks-key-alias',$env:CAPTIONROOM_KEY_ALIAS,'--ks-pass','env:CAPTIONROOM_STORE_PASSWORD','--key-pass',$keyPassword,'--out','build/captionroom.apk','build/aligned.apk')
Run "$bin/apksigner.bat" @('verify','--verbose','--print-certs','build/captionroom.apk')
Get-Item build/captionroom.apk | Select-Object FullName,Length

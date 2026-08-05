import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const projectRoot = process.cwd();
const gradleFile = path.join(projectRoot, 'src-tauri', 'gen', 'android', 'app', 'build.gradle.kts');
const manifestFile = path.join(projectRoot, 'src-tauri', 'gen', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const debugManifestFile = path.join(projectRoot, 'src-tauri', 'gen', 'android', 'app', 'src', 'debug', 'AndroidManifest.xml');

if (!fs.existsSync(gradleFile)) {
  console.error(`Android Gradle file not found: ${gradleFile}`);
  process.exit(1);
}

if (!fs.existsSync(manifestFile)) {
  console.error(`Android manifest not found: ${manifestFile}`);
  process.exit(1);
}

const original = fs.readFileSync(gradleFile, 'utf8');
let updated = original;

if (!updated.includes('import java.util.Base64')) {
  updated = updated.replace(
    'import java.util.Properties\n',
    'import java.util.Base64\nimport java.util.Properties\n'
  );
}

const signingBlock = `val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        keystorePropertiesFile.inputStream().use { load(it) }
    }
}
val envKeyAlias = System.getenv("ANDROID_KEY_ALIAS")
val envKeyPassword = System.getenv("ANDROID_KEY_PASSWORD")
val envKeyBase64 = System.getenv("ANDROID_KEY_BASE64")
val envKeystoreFile = if (
    !envKeyAlias.isNullOrBlank() &&
    !envKeyPassword.isNullOrBlank() &&
    !envKeyBase64.isNullOrBlank()
) {
    val outputFile = rootProject.layout.buildDirectory.file("keystore.jks").get().asFile
    outputFile.parentFile.mkdirs()
    outputFile.writeBytes(Base64.getDecoder().decode(envKeyBase64))
    outputFile
} else {
    null
}
val releaseKeystoreFile = when {
    keystorePropertiesFile.exists() -> file(keystoreProperties.getProperty("storeFile"))
    envKeystoreFile != null -> envKeystoreFile
    else -> null
}
val releaseKeystoreAlias = keystoreProperties.getProperty("keyAlias") ?: envKeyAlias
val releaseKeystorePassword = keystoreProperties.getProperty("password") ?: envKeyPassword

`;

if (!updated.includes('val keystorePropertiesFile = rootProject.file("keystore.properties")')) {
  updated = updated.replace('android {\n', `${signingBlock}android {\n`);
}

if (updated.includes('compileSdk = 34')) {
  updated = updated.replace('    compileSdk = 34', '    compileSdk = 35');
}

if (updated.includes('targetSdk = 34')) {
  updated = updated.replace('        targetSdk = 34', '        targetSdk = 35');
}

if (!updated.includes('signingConfigs {')) {
  updated = updated.replace(
    '    buildTypes {\n',
    `    signingConfigs {
        if (releaseKeystoreFile != null && !releaseKeystoreAlias.isNullOrBlank() && !releaseKeystorePassword.isNullOrBlank()) {
            create("release") {
                storeFile = releaseKeystoreFile
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeystoreAlias
                keyPassword = releaseKeystorePassword
            }
        }
    }
    buildTypes {\n`
  );
}

if (!updated.includes('signingConfig = signingConfigs.getByName("release")')) {
  updated = updated.replace(
    '        getByName("release") {\n            isMinifyEnabled = true\n',
    '        getByName("release") {\n            isMinifyEnabled = true\n            if (releaseKeystoreFile != null && !releaseKeystoreAlias.isNullOrBlank() && !releaseKeystorePassword.isNullOrBlank()) {\n                signingConfig = signingConfigs.getByName("release")\n            }\n'
  );
}

if (updated !== original) {
  fs.writeFileSync(gradleFile, updated);
  console.log(`Updated ${path.relative(projectRoot, gradleFile)}`);
} else {
  console.log(`No Android post-init changes needed for ${path.relative(projectRoot, gradleFile)}`);
}

const manifestOriginal = fs.readFileSync(manifestFile, 'utf8');
let manifestUpdated = manifestOriginal.replace(
  /^\s*<uses-permission\s+android:name="android\.permission\.INTERNET"\s*\/?>\s*\n?/m,
  ''
);

if (manifestUpdated !== manifestOriginal) {
  fs.writeFileSync(manifestFile, manifestUpdated);
  console.log(`Updated ${path.relative(projectRoot, manifestFile)}`);
} else {
  console.log(`No Android manifest changes needed for ${path.relative(projectRoot, manifestFile)}`);
}

const debugManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`;

if (!fs.existsSync(debugManifestFile) || fs.readFileSync(debugManifestFile, 'utf8') !== debugManifest) {
  fs.mkdirSync(path.dirname(debugManifestFile), { recursive: true });
  fs.writeFileSync(debugManifestFile, debugManifest);
  console.log(`Updated ${path.relative(projectRoot, debugManifestFile)}`);
} else {
  console.log(`No Android debug manifest changes needed for ${path.relative(projectRoot, debugManifestFile)}`);
}

import JSZip from 'jszip';
import {WALLPAPERS} from '../data/defaultApps';
import {AndroidApp, LauncherConfig, WallpaperId} from '../types/launcher';

export interface GeneratedProjectFile {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'toml' | 'yaml' | 'markdown' | 'properties';
  content: string;
  description: string;
}

const KOTLIN_KEYWORDS = new Set([
  'package', 'as', 'typealias', 'class', 'this', 'super', 'val', 'var',
  'fun', 'for', 'null', 'true', 'false', 'is', 'in', 'throw', 'return',
  'break', 'continue', 'object', 'if', 'try', 'else', 'while', 'do',
  'when', 'interface', 'typeof', 'new', 'default', 'public', 'private',
]);

export function sanitizePackageId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  const parts = cleaned
    .split('.')
    .filter(Boolean)
    .map((segment) => {
      const safe = /^[a-z]/.test(segment) ? segment : `app${segment}`;
      return KOTLIN_KEYWORDS.has(safe) ? `${safe}app` : safe;
    });
  if (parts.length < 2) {
    return 'com.raillauncher.app';
  }
  return parts.join('.');
}

export function sanitizeLauncherName(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 40);
  return cleaned || 'RailLauncher';
}

function escapeKotlinString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateAndroidProjectFiles(
  config: LauncherConfig,
  apps: AndroidApp[],
): GeneratedProjectFile[] {
  const pkg = sanitizePackageId(config.packageId);
  const pkgPath = pkg.replace(/\./g, '/');
  const appName = sanitizeLauncherName(config.launcherName);

  const appById = new Map(apps.map((a) => [a.id, a]));
  const hiddenSet = new Set(config.hiddenAppIds);

  const toPackageList = (ids: string[]) =>
    ids
      .map((id) => appById.get(id)?.packageName)
      .filter((v): v is string => Boolean(v));

  const staticPackages = config.staticAppIds
    .filter((id) => !hiddenSet.has(id))
    .map((id) => appById.get(id)?.packageName)
    .filter((v): v is string => Boolean(v));
  const hiddenPackages = toPackageList(config.hiddenAppIds);
  const frictionPackages = toPackageList(config.frictionAppIds);
  const workHiddenPackages = toPackageList(config.workHiddenAppIds);
  const digestUrgentPackages = toPackageList(config.digestUrgentAppIds);

  const formatKotlinStrings = (items: string[]) =>
    items.map((p) => `"${escapeKotlinString(p)}"`).join(',\n            ');

  const staticListKotlin = formatKotlinStrings(staticPackages);
  const hiddenSetKotlin = formatKotlinStrings(hiddenPackages);
  const frictionSetKotlin = formatKotlinStrings(frictionPackages);
  const workHiddenSetKotlin = formatKotlinStrings(workHiddenPackages);
  const digestUrgentSetKotlin = formatKotlinStrings(digestUrgentPackages);

  const layoutModeConst =
    config.layoutMode === 'text_only'
      ? 'text_only'
      : config.layoutMode === 'type_to_open'
        ? 'type_to_open'
        : 'grid_icons';
  const windDownLayoutConst =
    config.windDownLayoutMode === 'text_only' || config.windDownLayoutMode === 'type_to_open'
      ? config.windDownLayoutMode
      : 'keep';

  const defaultLockSaltKotlin = escapeKotlinString(config.settingsLockSalt || '');
  const defaultLockHashKotlin = escapeKotlinString(config.settingsLockHash || '');

  const defaultGroupsPayload = config.appGroups.map((g) => ({
    id: g.id.slice(0, 40),
    name: g.name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 30) || 'Folder',
    packages: g.appIds
      .filter((id) => !hiddenSet.has(id))
      .map((id) => appById.get(id)?.packageName)
      .filter((p): p is string => Boolean(p)),
  }));
  const defaultGroupsJsonKotlin = escapeKotlinString(JSON.stringify(defaultGroupsPayload));

  const defaultAliasesPayload: Record<string, string> = {};
  Object.entries(config.appAliases || {}).forEach(([appId, rawAlias]) => {
    const targetPkg = appById.get(appId)?.packageName;
    const cleanAlias = rawAlias.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 32);
    if (targetPkg && cleanAlias) {
      defaultAliasesPayload[targetPkg] = cleanAlias;
    }
  });
  const defaultAliasesJsonKotlin = escapeKotlinString(JSON.stringify(defaultAliasesPayload));

  const validWallpaperId: WallpaperId =
    config.wallpaper in WALLPAPERS ? config.wallpaper : 'pastel_sage';
  const pastelWallpapersKotlin = (Object.keys(WALLPAPERS) as WallpaperId[])
    .map((id) => {
      const wp = WALLPAPERS[id];
      return `PastelWallpaperOption(id = "${escapeKotlinString(id)}", label = "${escapeKotlinString(wp.name)}", argbHex = ${wp.argbHex}L, isLight = ${wp.isLight})`;
    })
    .join(',\n            ');

  const files: GeneratedProjectFile[] = [
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Setup, cloud APK build, digital wellbeing features, and Android Studio guide',
      content: `# ${appName}

> **⚡ 100% Vibe-Coded Project Notice:** This Android launcher was **100% vibe coded** through conversational AI prompting to help people spend less time on their phones. Expect direct, practical Kotlin + Jetpack Compose code built rapidly for personal simplicity and digital wellbeing rather than polished enterprise software.

A minimalist, offline-first single-screen Android launcher built with Kotlin and Jetpack Compose.

## Android Compatibility
- **Runs on:** **Android 8.0 (Oreo / API 26)** and newer (through Android 15/16)
- **Compiled / Targeted for:** **Android 15 (API 35)**

## Features Implemented
- **Three Home Screen Modes**:
  - **Icons (6×4)**: 6 static apps pinned in the left column, with 3 scrollable columns (6 rows visible) on the right and optional App Groups (tap to open, long-press to rename/edit).
  - **Names Only (No Icons)**: Minimalist text-only list with unified hairline rows and your 6 static app names pinned seamlessly at the bottom.
  - **Type to Open**: Complete blank minimalism—hides all apps (including your Static 6) until you type in Quick Search.
- **Screen Time & Usage Analytics (\`UsageStatsManager\`)**: Tracks daily screen time per app, open counts, phone unlocks, and canceled pauses — sortable by **Most Time Spent** or **Most Opened** inside Settings → Habits, with a calm optional summary line on Home.
- **Intention Prompt, Session Budgets & Cooldowns**: Flagged high-friction apps ask *"Why are you opening this?"* with optional 1m/5m/10m budgets and block impulsive re-opens during your cooldown window.
- **Wind-Down & Work Focus Schedules**: Automatically enable greyscale / Type-to-Open layout during evening Wind-Down hours, and hide distracting apps during Work Focus hours.
- **Settings Impulse Shield & Hidden Apps Password**: Adds a configurable cooldown timer (0s–60s) before weakening limits, plus salted SHA-256 password protection for unhiding apps or entering Settings.
- **Calm Notification Digest (\`NotificationListenerService\`)**: Holds non-urgent notifications locally off the lock screen into a quiet digest card on the Widget Screen while letting urgent apps through.
- **Two-Screen Pager Only + App Widgets**: Opens directly to Home; swipe left-to-right for hosted Android \`AppWidgetHost\` widgets. Requests zero internet permissions (\`android:allowBackup="false"\`).

## Option A: Open in Android Studio & Build an APK
1. Open Android Studio and choose **Open** on this extracted folder (containing \`settings.gradle.kts\` and \`app/\`).
2. Let Gradle sync finish (install Android SDK 35 if prompted).
3. Click **Build → Build App Bundle(s) / APK(s) → Build APK(s)** (or plug in your phone with USB debugging enabled and press **Run**).

## Option B: Build Debug & Release APKs via GitHub Actions (No Android Studio Needed)
1. Upload all files from this folder to a GitHub repository (make sure the hidden \`.github/workflows/build-apk.yml\` folder is included).
2. Open the **Actions** tab and run **Build Android APKs** (or push to \`main\`).
3. Download \`app-debug-apk\` (ready to sideload) or \`app-release-apk\`.
4. *(Optional Release Signing)* Add repository secrets \`KEYSTORE_BASE64\`, \`KEYSTORE_PASSWORD\`, \`KEY_ALIAS\`, and \`KEY_PASSWORD\`.
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      language: 'yaml',
      description: 'Builds Debug and Release Android APKs in the cloud via GitHub Actions',
      content: `name: Build Android APKs

on:
  push:
    branches: [ "main", "master" ]
    tags: [ "v*" ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v5

      - name: Set up JDK 17
        uses: actions/setup-java@v5
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Decode optional release keystore
        env:
          KEYSTORE_BASE64: \${{ secrets.KEYSTORE_BASE64 }}
        run: |
          if [ -n "$KEYSTORE_BASE64" ]; then
            echo "$KEYSTORE_BASE64" | base64 -d > release-keystore.jks
            echo "KEYSTORE_PATH=$GITHUB_WORKSPACE/release-keystore.jks" >> "$GITHUB_ENV"
          fi

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v5
        with:
          gradle-version: '8.9'

      - name: Build Debug & Release APKs
        env:
          KEYSTORE_PASSWORD: \${{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.KEY_ALIAS }}
          KEY_PASSWORD: \${{ secrets.KEY_PASSWORD }}
        run: gradle assembleDebug assembleRelease --no-daemon

      - name: Upload Debug APK
        uses: actions/upload-artifact@v5
        with:
          name: app-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk

      - name: Upload Release APK
        uses: actions/upload-artifact@v5
        with:
          name: app-release-apk
          path: app/build/outputs/apk/release/*.apk

      - name: Publish APKs to GitHub Releases
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          if [[ "\${GITHUB_REF}" == refs/tags/* ]]; then
            TAG="\${GITHUB_REF_NAME}"
          else
            TAG="latest"
          fi
          ASSETS=("app/build/outputs/apk/debug/app-debug.apk")
          for f in app/build/outputs/apk/release/*.apk; do
            [ -f "$f" ] && ASSETS+=("$f")
          done
          NOTES="Automated APK build from commit \${GITHUB_SHA::7}. Install \\\`app-release.apk\\\` (recommended, R8-optimized for smooth scrolling) on Android 8.0+."
          if gh release view "$TAG" >/dev/null 2>&1; then
            gh release upload "$TAG" "\${ASSETS[@]}" --clobber
            gh release edit "$TAG" --notes "$NOTES"
          else
            gh release create "$TAG" "\${ASSETS[@]}" \\
              --title "${appName} ($TAG)" \\
              --notes "$NOTES"
          fi
`,
    },
    {
      path: 'settings.gradle.kts',
      language: 'gradle',
      description: 'Gradle plugin management and root project definition',
      content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${appName.replace(/[^a-zA-Z0-9_-]/g, '') || 'RailLauncher'}"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      language: 'gradle',
      description: 'Top-level Gradle build configuration',
      content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
`,
    },
    {
      path: 'gradle.properties',
      language: 'properties',
      description: 'JVM and AndroidX build properties',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'gradle/wrapper/gradle-wrapper.properties',
      language: 'properties',
      description: 'Gradle 8.9 wrapper distribution metadata for CLI and Android Studio',
      content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.9-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
    },
    {
      path: 'gradle/libs.versions.toml',
      language: 'toml',
      description: 'Version catalog for Compose, Material 3, and DataStore',
      content: `[versions]
agp = "8.7.3"
kotlin = "2.0.21"
coreKtx = "1.15.0"
lifecycleRuntimeKtx = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
datastore = "1.1.1"
coroutines = "1.9.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycleRuntimeKtx" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycleRuntimeKtx" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
`,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'App module dependencies and Android SDK configuration',
      content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "${pkg}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "1.2.0"
    }

    signingConfigs {
        val keystorePath = System.getenv("KEYSTORE_PATH")
        if (!keystorePath.isNullOrBlank() && file(keystorePath).exists()) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isDebuggable = false
            // Fall back to debug signing so CI produces an installable R8-optimized release APK even without custom keystore secrets
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      language: 'properties',
      description: 'R8 / ProGuard rules for release builds',
      content: `# Keep Compose, DataStore, and system service classes intact under R8
-dontwarn java.lang.invoke.StringConcatFactory
-keepattributes *Annotation*
-keep class ${pkg}.service.CalmNotificationListenerService { *; }
-keep class ${pkg}.model.** { *; }
-dontwarn kotlinx.coroutines.**
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Home Launcher declaration, UsageStatsManager permission, and CalmNotificationListenerService registration',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Normal permission used only when the user picks an image for the Lock Screen -->
    <uses-permission android:name="android.permission.SET_WALLPAPER" />
    <!-- Allows launching Android's system uninstall prompt from the app long-press menu -->
    <uses-permission android:name="android.permission.REQUEST_DELETE_PACKAGES" />
    <!-- Optional local-only usage stats permission so the launcher can show screen time & app opens -->
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />

    <!-- Required on Android 11+ to query installed launchable apps locally (no network permissions requested) -->
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.RailLauncher">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:clearTaskOnLaunch="true"
            android:stateNotNeeded="true"
            android:windowSoftInputMode="adjustNothing">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".service.CalmNotificationListenerService"
            android:exported="false"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      language: 'xml',
      description: 'Adaptive launcher icon specification supporting background, foreground, and Material You monochrome layers',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      language: 'xml',
      description: 'Round adaptive launcher icon specification',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      language: 'xml',
      description: 'Deep slate background vector for the adaptive launcher icon',
      content: `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#171E29"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      language: 'xml',
      description: 'Minimalist pinned rail + calm horizon foreground icon vector',
      content: `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#E2ECE5"
        android:pathData="M34,32c0,-1.66 1.34,-3 3,-3h6c1.66,0 3,1.34 3,3v44c0,1.66 -1.34,3 -3,3h-6c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#64748B"
        android:pathData="M51,33h1.5v42h-1.5z" />
    <path
        android:fillColor="#94A3B8"
        android:pathData="M58,34c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#94A3B8"
        android:pathData="M71,34c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#94A3B8"
        android:pathData="M58,47c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#94A3B8"
        android:pathData="M71,47c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_monochrome.xml',
      language: 'xml',
      description: 'Monochrome layer for Android 13+ themed icons',
      content: `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#000000"
        android:pathData="M34,32c0,-1.66 1.34,-3 3,-3h6c1.66,0 3,1.34 3,3v44c0,1.66 -1.34,3 -3,3h-6c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#000000"
        android:pathData="M51,33h1.5v42h-1.5z" />
    <path
        android:fillColor="#000000"
        android:pathData="M58,34c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#000000"
        android:pathData="M71,34c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#000000"
        android:pathData="M58,47c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
    <path
        android:fillColor="#000000"
        android:pathData="M71,47c0,-1.66 1.34,-3 3,-3h4c1.66,0 3,1.34 3,3v4c0,1.66 -1.34,3 -3,3h-4c-1.66,0 -3,-1.34 -3,-3z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      language: 'xml',
      description: 'Launcher display name resource',
      content: `<resources>
    <string name="app_name">${escapeXmlText(appName)}</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      language: 'xml',
      description: 'Solid pastel Home theme (keeps images off the Home Screen)',
      content: `<resources>
    <style name="Theme.RailLauncher" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowShowWallpaper">false</item>
        <item name="android:windowBackground">@android:color/black</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/model/AppInfo.kt`,
      language: 'kotlin',
      description: 'App, group, wallpaper, widget, usage summary, and calm digest data models',
      content: `package ${pkg}.model

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.ImageBitmap

@Immutable
data class AppInfo(
    val packageName: String,
    val activityName: String,
    val label: String,
    val icon: ImageBitmap?,
    val userSerial: Long = 0L,
    val isWorkProfile: Boolean = false
) {
    val uniqueKey: String
        get() = "\$packageName:\$userSerial"
}

@Immutable
data class AppGroupRecord(
    val id: String,
    val name: String,
    val packages: List<String>
)

@Immutable
data class WidgetEntry(
    val id: Int,
    val heightDp: Int = 200
)

@Immutable
data class PastelWallpaperOption(
    val id: String,
    val label: String,
    val argbHex: Long,
    val isLight: Boolean
)

@Immutable
data class AppUsageStat(
    val packageName: String,
    val displayName: String,
    val foregroundSeconds: Long,
    val openCount: Int,
    val lastClosedTimestampMs: Long = 0L
)

@Immutable
data class IntentionLogRecord(
    val packageName: String,
    val appLabel: String,
    val reason: String,
    val budgetMinutes: Int?,
    val timestampMs: Long
)

@Immutable
data class UsageOverview(
    val hasUsagePermission: Boolean = false,
    val unlocksToday: Int = 0,
    val pausesSavedToday: Int = 0,
    val totalForegroundSeconds: Long = 0L,
    val totalOpensToday: Int = 0,
    val byPackage: Map<String, AppUsageStat> = emptyMap(),
    val recentIntentions: List<IntentionLogRecord> = emptyList()
)

@Immutable
data class CalmDigestItem(
    val key: String,
    val packageName: String,
    val appLabel: String,
    val title: String,
    val text: String,
    val postedAtMs: Long
)
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/LauncherPreferences.kt`,
      language: 'kotlin',
      description: 'DataStore persistence for 3 Home modes, schedules, friction/cooldowns, impulse shield, calm digest, local counters, and JSON backup/restore',
      content: `package ${pkg}.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import ${pkg}.model.AppGroupRecord
import ${pkg}.model.IntentionLogRecord
import ${pkg}.model.PastelWallpaperOption
import ${pkg}.model.WidgetEntry
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Context.dataStore by preferencesDataStore(name = "rail_launcher_prefs")

data class LauncherPrefsState(
    val layoutMode: String,
    val staticPackages: List<String>,
    val hiddenPackages: Set<String>,
    val frictionPackages: Set<String>,
    val requireIntentionPrompt: Boolean,
    val cooldownMinutes: Int,
    val windDownEnabled: Boolean,
    val windDownStartHour: Int,
    val windDownEndHour: Int,
    val windDownGrayscale: Boolean,
    val windDownLayoutMode: String,
    val workHoursEnabled: Boolean,
    val workStartHour: Int,
    val workEndHour: Int,
    val workHiddenPackages: Set<String>,
    val showDailyStatsBanner: Boolean,
    val impulseShieldSeconds: Int,
    val calmDigestEnabled: Boolean,
    val digestUrgentPackages: Set<String>,
    val appGroups: List<AppGroupRecord>,
    val appAliases: Map<String, String>,
    val showLabels: Boolean,
    val showQuickSearch: Boolean,
    val excludeStaticFromScrollGrid: Boolean,
    val grayscaleMode: Boolean,
    val mindfulLaunchDelay: Boolean,
    val mindfulDelaySeconds: Int,
    val exemptStaticFromDelay: Boolean,
    val lockAllSettingsWithPassword: Boolean,
    val wallpaperId: String,
    val hasHiddenPassword: Boolean,
    val widgetEntries: List<WidgetEntry>,
    val pausesSavedToday: Int,
    val localOpensToday: Map<String, Int>,
    val localLastLaunchedAt: Map<String, Long>,
    val recentIntentions: List<IntentionLogRecord>
)

class LauncherPreferences(private val context: Context) {

    companion object {
        const val MODE_GRID_ICONS = "grid_icons"
        const val MODE_TEXT_ONLY = "text_only"
        const val MODE_TYPE_TO_OPEN = "type_to_open"

        private val KEY_LAYOUT_MODE = stringPreferencesKey("layout_mode")
        private val KEY_STATIC_ORDER = stringPreferencesKey("static_packages_ordered")
        private val KEY_HIDDEN_SET = stringSetPreferencesKey("hidden_packages")
        private val KEY_FRICTION_SET = stringSetPreferencesKey("friction_packages")
        private val KEY_REQUIRE_INTENTION = booleanPreferencesKey("require_intention_prompt")
        private val KEY_COOLDOWN_MINUTES = intPreferencesKey("cooldown_minutes")
        private val KEY_WIND_DOWN_ENABLED = booleanPreferencesKey("wind_down_enabled")
        private val KEY_WIND_DOWN_START = intPreferencesKey("wind_down_start_hour")
        private val KEY_WIND_DOWN_END = intPreferencesKey("wind_down_end_hour")
        private val KEY_WIND_DOWN_GRAYSCALE = booleanPreferencesKey("wind_down_grayscale")
        private val KEY_WIND_DOWN_LAYOUT = stringPreferencesKey("wind_down_layout_mode")
        private val KEY_WORK_HOURS_ENABLED = booleanPreferencesKey("work_hours_enabled")
        private val KEY_WORK_START = intPreferencesKey("work_start_hour")
        private val KEY_WORK_END = intPreferencesKey("work_end_hour")
        private val KEY_WORK_HIDDEN_SET = stringSetPreferencesKey("work_hidden_packages")
        private val KEY_SHOW_DAILY_STATS = booleanPreferencesKey("show_daily_stats_banner")
        private val KEY_IMPULSE_SHIELD_SEC = intPreferencesKey("impulse_shield_seconds")
        private val KEY_CALM_DIGEST_ENABLED = booleanPreferencesKey("calm_digest_enabled")
        private val KEY_DIGEST_URGENT_SET = stringSetPreferencesKey("digest_urgent_packages")

        private val KEY_GROUPS_JSON = stringPreferencesKey("app_groups_json")
        private val KEY_ALIASES_JSON = stringPreferencesKey("app_aliases_json")
        private val KEY_SHOW_LABELS = booleanPreferencesKey("show_labels")
        private val KEY_SHOW_QUICK_SEARCH = booleanPreferencesKey("show_quick_search")
        private val KEY_EXCLUDE_STATIC = booleanPreferencesKey("exclude_static_from_scroll")
        private val KEY_GRAYSCALE_MODE = booleanPreferencesKey("grayscale_mode")
        private val KEY_MINDFUL_DELAY = booleanPreferencesKey("mindful_launch_delay")
        private val KEY_MINDFUL_DELAY_SECONDS = intPreferencesKey("mindful_delay_seconds")
        private val KEY_EXEMPT_STATIC_DELAY = booleanPreferencesKey("exempt_static_from_delay")
        private val KEY_LOCK_ALL_SETTINGS = booleanPreferencesKey("lock_all_settings")
        private val KEY_WALLPAPER_ID = stringPreferencesKey("wallpaper_id")
        private val KEY_HIDDEN_LOCK_SALT = stringPreferencesKey("hidden_lock_salt")
        private val KEY_HIDDEN_LOCK_HASH = stringPreferencesKey("hidden_lock_hash")
        private val KEY_WIDGET_IDS = stringPreferencesKey("app_widget_ids")

        private val KEY_STATS_DATE = stringPreferencesKey("usage_stats_date")
        private val KEY_PAUSES_SAVED = intPreferencesKey("pauses_saved_today")
        private val KEY_LOCAL_OPENS_JSON = stringPreferencesKey("local_opens_json")
        private val KEY_LAST_LAUNCHED_JSON = stringPreferencesKey("last_launched_json")
        private val KEY_INTENTION_LOGS_JSON = stringPreferencesKey("intention_logs_json")

        val PASTEL_WALLPAPERS = listOf(
            ${pastelWallpapersKotlin}
        )

        const val DEFAULT_WALLPAPER_ID = "${escapeKotlinString(validWallpaperId)}"
        const val DEFAULT_GRAYSCALE_MODE = ${config.grayscaleMode}
        const val DEFAULT_MINDFUL_DELAY = ${config.mindfulLaunchDelayEnabled}
        const val DEFAULT_MINDFUL_DELAY_SECONDS = ${config.mindfulDelaySeconds}
        const val DEFAULT_EXEMPT_STATIC_DELAY = ${config.exemptStaticFromDelay}
        const val DEFAULT_SHOW_QUICK_SEARCH = ${config.showQuickSearch}
        const val DEFAULT_LOCK_ALL_SETTINGS = ${config.lockAllSettingsWithPassword}
        const val DEFAULT_REQUIRE_INTENTION = ${config.requireIntentionPrompt}
        const val DEFAULT_COOLDOWN_MINUTES = ${config.cooldownMinutes}
        const val DEFAULT_WIND_DOWN_ENABLED = ${config.windDownEnabled}
        const val DEFAULT_WIND_DOWN_START = ${config.windDownStartHour}
        const val DEFAULT_WIND_DOWN_END = ${config.windDownEndHour}
        const val DEFAULT_WIND_DOWN_GRAYSCALE = ${config.windDownGrayscale}
        const val DEFAULT_WIND_DOWN_LAYOUT = "${windDownLayoutConst}"
        const val DEFAULT_WORK_HOURS_ENABLED = ${config.workHoursEnabled}
        const val DEFAULT_WORK_START = ${config.workStartHour}
        const val DEFAULT_WORK_END = ${config.workEndHour}
        const val DEFAULT_SHOW_DAILY_STATS = ${config.showDailyStatsBanner}
        const val DEFAULT_IMPULSE_SHIELD_SECONDS = ${config.impulseShieldSeconds}
        const val DEFAULT_CALM_DIGEST_ENABLED = ${config.calmDigestEnabled}
        private const val DEFAULT_HIDDEN_LOCK_SALT = "${defaultLockSaltKotlin}"
        private const val DEFAULT_HIDDEN_LOCK_HASH = "${defaultLockHashKotlin}"

        fun findWallpaper(id: String): PastelWallpaperOption {
            return PASTEL_WALLPAPERS.firstOrNull { it.id == id } ?: PASTEL_WALLPAPERS.first()
        }

        val DEFAULT_STATIC_PACKAGES = listOf(
            ${staticListKotlin || '"com.google.android.dialer"'}
        )

        val DEFAULT_HIDDEN_PACKAGES = setOf<String>(
            ${hiddenSetKotlin}
        )

        val DEFAULT_FRICTION_PACKAGES = setOf<String>(
            ${frictionSetKotlin}
        )

        val DEFAULT_WORK_HIDDEN_PACKAGES = setOf<String>(
            ${workHiddenSetKotlin}
        )

        val DEFAULT_DIGEST_URGENT_PACKAGES = setOf<String>(
            ${digestUrgentSetKotlin}
        )

        private const val DEFAULT_GROUPS_JSON = "${defaultGroupsJsonKotlin}"
        private const val DEFAULT_ALIASES_JSON = "${defaultAliasesJsonKotlin}"

        fun todayDateKey(): String {
            return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        }
    }

    private fun normalizeLayoutMode(raw: String): String {
        return when (raw) {
            MODE_TEXT_ONLY -> MODE_TEXT_ONLY
            MODE_TYPE_TO_OPEN -> MODE_TYPE_TO_OPEN
            else -> MODE_GRID_ICONS
        }
    }

    private fun normalizeWindDownLayout(raw: String): String {
        return when (raw) {
            MODE_TEXT_ONLY -> MODE_TEXT_ONLY
            MODE_TYPE_TO_OPEN -> MODE_TYPE_TO_OPEN
            else -> "keep"
        }
    }

    private fun normalizeDelaySeconds(raw: Int): Int {
        return when (raw) {
            1, 2, 3, 5 -> raw
            else -> 2
        }
    }

    private fun normalizeCooldownMinutes(raw: Int): Int {
        return when (raw) {
            0, 5, 10, 15, 30 -> raw
            else -> 10
        }
    }

    private fun normalizeImpulseShieldSeconds(raw: Int): Int {
        return when (raw) {
            0, 15, 30, 60 -> raw
            else -> 15
        }
    }

    private fun parseGroups(rawJson: String): List<AppGroupRecord> {
        return runCatching {
            val array = JSONArray(rawJson)
            val result = mutableListOf<AppGroupRecord>()
            for (i in 0 until array.length()) {
                val obj = array.optJSONObject(i) ?: continue
                val id = obj.optString("id").trim().take(40)
                val name = obj.optString("name").replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(30)
                if (id.isBlank() || name.isBlank()) continue
                val pkgArray = obj.optJSONArray("packages") ?: JSONArray()
                val pkgs = mutableListOf<String>()
                for (j in 0 until pkgArray.length()) {
                    val pkgName = pkgArray.optString(j).trim()
                    if (pkgName.isNotBlank() && !pkgs.contains(pkgName)) {
                        pkgs.add(pkgName)
                    }
                }
                result.add(AppGroupRecord(id = id, name = name, packages = pkgs))
            }
            result
        }.getOrDefault(emptyList())
    }

    private fun serializeGroups(groups: List<AppGroupRecord>): String {
        val array = JSONArray()
        groups.forEach { group ->
            val obj = JSONObject()
            obj.put("id", group.id.take(40))
            obj.put("name", group.name.take(30))
            val pkgArray = JSONArray()
            group.packages.distinct().forEach { pkgArray.put(it) }
            obj.put("packages", pkgArray)
            array.put(obj)
        }
        return array.toString()
    }

    private fun parseAliases(rawJson: String): Map<String, String> {
        return runCatching {
            val obj = JSONObject(rawJson)
            val result = mutableMapOf<String, String>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val pkgName = keys.next().trim()
                val alias = obj.optString(pkgName)
                    .replace(Regex("[\\u0000-\\u001F<>]"), "")
                    .trim()
                    .take(32)
                if (pkgName.isNotBlank() && alias.isNotBlank()) {
                    result[pkgName] = alias
                }
            }
            result
        }.getOrDefault(emptyMap())
    }

    private fun serializeAliases(aliases: Map<String, String>): String {
        val obj = JSONObject()
        aliases.forEach { (pkgName, alias) ->
            val clean = alias.replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(32)
            if (pkgName.isNotBlank() && clean.isNotBlank()) {
                obj.put(pkgName, clean)
            }
        }
        return obj.toString()
    }

    private fun parseIntMap(rawJson: String): Map<String, Int> {
        return runCatching {
            val obj = JSONObject(rawJson)
            val result = mutableMapOf<String, Int>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                result[key] = obj.optInt(key, 0).coerceAtLeast(0)
            }
            result
        }.getOrDefault(emptyMap())
    }

    private fun parseLongMap(rawJson: String): Map<String, Long> {
        return runCatching {
            val obj = JSONObject(rawJson)
            val result = mutableMapOf<String, Long>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                result[key] = obj.optLong(key, 0L).coerceAtLeast(0L)
            }
            result
        }.getOrDefault(emptyMap())
    }

    private fun parseIntentions(rawJson: String): List<IntentionLogRecord> {
        return runCatching {
            val arr = JSONArray(rawJson)
            val out = mutableListOf<IntentionLogRecord>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val pkgName = o.optString("packageName")
                val label = o.optString("appLabel")
                val reason = o.optString("reason")
                val ts = o.optLong("timestampMs", 0L)
                val budgetRaw = o.optInt("budgetMinutes", -1)
                if (pkgName.isNotBlank() && reason.isNotBlank()) {
                    out.add(
                        IntentionLogRecord(
                            packageName = pkgName,
                            appLabel = label.ifBlank { pkgName },
                            reason = reason,
                            budgetMinutes = if (budgetRaw > 0) budgetRaw else null,
                            timestampMs = ts
                        )
                    )
                }
            }
            out
        }.getOrDefault(emptyList())
    }

    private fun serializeIntentions(items: List<IntentionLogRecord>): String {
        val arr = JSONArray()
        items.take(25).forEach { entry ->
            val o = JSONObject()
            o.put("packageName", entry.packageName)
            o.put("appLabel", entry.appLabel)
            o.put("reason", entry.reason)
            o.put("budgetMinutes", entry.budgetMinutes ?: -1)
            o.put("timestampMs", entry.timestampMs)
            arr.put(o)
        }
        return arr.toString()
    }

    private fun parseWidgetEntries(raw: String): List<WidgetEntry> {
        val seen = mutableSetOf<Int>()
        return raw.split(",").mapNotNull { token ->
            val parts = token.trim().split(":")
            val id = parts.getOrNull(0)?.toIntOrNull() ?: return@mapNotNull null
            if (!seen.add(id)) return@mapNotNull null
            val height = (parts.getOrNull(1)?.toIntOrNull() ?: 200).coerceIn(100, 420)
            WidgetEntry(id = id, heightDp = height)
        }
    }

    private fun serializeWidgetEntries(entries: List<WidgetEntry>): String {
        return entries.joinToString(",") { "\${it.id}:\${it.heightDp.coerceIn(100, 420)}" }
    }

    val preferencesFlow: Flow<LauncherPrefsState> = context.dataStore.data.map { prefs ->
        val layoutMode = normalizeLayoutMode(prefs[KEY_LAYOUT_MODE] ?: "${layoutModeConst}")
        val hiddenSet = prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES
        val staticRaw = prefs[KEY_STATIC_ORDER]
        val staticList = (if (staticRaw != null) {
            staticRaw.split("|").filter { it.isNotBlank() }
        } else {
            DEFAULT_STATIC_PACKAGES
        })
            .filter { !hiddenSet.contains(it) }
            .take(6)

        val groups = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
        val aliases = parseAliases(prefs[KEY_ALIASES_JSON] ?: DEFAULT_ALIASES_JSON)
        val widgetEntries = parseWidgetEntries(prefs[KEY_WIDGET_IDS].orEmpty())
        val resolvedWallpaperId = findWallpaper(prefs[KEY_WALLPAPER_ID] ?: DEFAULT_WALLPAPER_ID).id

        val lockSalt = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
        val lockHash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH
        val hasPwd = lockSalt.isNotBlank() && lockHash.isNotBlank()

        val today = todayDateKey()
        val storedDate = prefs[KEY_STATS_DATE] ?: today
        val sameDay = storedDate == today

        LauncherPrefsState(
            layoutMode = layoutMode,
            staticPackages = staticList,
            hiddenPackages = hiddenSet,
            frictionPackages = prefs[KEY_FRICTION_SET] ?: DEFAULT_FRICTION_PACKAGES,
            requireIntentionPrompt = prefs[KEY_REQUIRE_INTENTION] ?: DEFAULT_REQUIRE_INTENTION,
            cooldownMinutes = normalizeCooldownMinutes(prefs[KEY_COOLDOWN_MINUTES] ?: DEFAULT_COOLDOWN_MINUTES),
            windDownEnabled = prefs[KEY_WIND_DOWN_ENABLED] ?: DEFAULT_WIND_DOWN_ENABLED,
            windDownStartHour = (prefs[KEY_WIND_DOWN_START] ?: DEFAULT_WIND_DOWN_START).coerceIn(0, 23),
            windDownEndHour = (prefs[KEY_WIND_DOWN_END] ?: DEFAULT_WIND_DOWN_END).coerceIn(0, 23),
            windDownGrayscale = prefs[KEY_WIND_DOWN_GRAYSCALE] ?: DEFAULT_WIND_DOWN_GRAYSCALE,
            windDownLayoutMode = normalizeWindDownLayout(prefs[KEY_WIND_DOWN_LAYOUT] ?: DEFAULT_WIND_DOWN_LAYOUT),
            workHoursEnabled = prefs[KEY_WORK_HOURS_ENABLED] ?: DEFAULT_WORK_HOURS_ENABLED,
            workStartHour = (prefs[KEY_WORK_START] ?: DEFAULT_WORK_START).coerceIn(0, 23),
            workEndHour = (prefs[KEY_WORK_END] ?: DEFAULT_WORK_END).coerceIn(0, 23),
            workHiddenPackages = prefs[KEY_WORK_HIDDEN_SET] ?: DEFAULT_WORK_HIDDEN_PACKAGES,
            showDailyStatsBanner = prefs[KEY_SHOW_DAILY_STATS] ?: DEFAULT_SHOW_DAILY_STATS,
            impulseShieldSeconds = normalizeImpulseShieldSeconds(prefs[KEY_IMPULSE_SHIELD_SEC] ?: DEFAULT_IMPULSE_SHIELD_SECONDS),
            calmDigestEnabled = prefs[KEY_CALM_DIGEST_ENABLED] ?: DEFAULT_CALM_DIGEST_ENABLED,
            digestUrgentPackages = prefs[KEY_DIGEST_URGENT_SET] ?: DEFAULT_DIGEST_URGENT_PACKAGES,
            appGroups = groups,
            appAliases = aliases,
            showLabels = prefs[KEY_SHOW_LABELS] ?: ${config.showAppLabels},
            showQuickSearch = prefs[KEY_SHOW_QUICK_SEARCH] ?: DEFAULT_SHOW_QUICK_SEARCH,
            excludeStaticFromScrollGrid = prefs[KEY_EXCLUDE_STATIC] ?: ${config.excludeStaticFromScrollGrid},
            grayscaleMode = prefs[KEY_GRAYSCALE_MODE] ?: DEFAULT_GRAYSCALE_MODE,
            mindfulLaunchDelay = prefs[KEY_MINDFUL_DELAY] ?: DEFAULT_MINDFUL_DELAY,
            mindfulDelaySeconds = normalizeDelaySeconds(prefs[KEY_MINDFUL_DELAY_SECONDS] ?: DEFAULT_MINDFUL_DELAY_SECONDS),
            exemptStaticFromDelay = prefs[KEY_EXEMPT_STATIC_DELAY] ?: DEFAULT_EXEMPT_STATIC_DELAY,
            lockAllSettingsWithPassword = hasPwd && (prefs[KEY_LOCK_ALL_SETTINGS] ?: DEFAULT_LOCK_ALL_SETTINGS),
            wallpaperId = resolvedWallpaperId,
            hasHiddenPassword = hasPwd,
            widgetEntries = widgetEntries,
            pausesSavedToday = if (sameDay) prefs[KEY_PAUSES_SAVED] ?: 0 else 0,
            localOpensToday = if (sameDay) parseIntMap(prefs[KEY_LOCAL_OPENS_JSON] ?: "{}") else emptyMap(),
            localLastLaunchedAt = if (sameDay) parseLongMap(prefs[KEY_LAST_LAUNCHED_JSON] ?: "{}") else emptyMap(),
            recentIntentions = if (sameDay) parseIntentions(prefs[KEY_INTENTION_LOGS_JSON] ?: "[]") else emptyList()
        )
    }

    suspend fun setLayoutMode(mode: String) {
        context.dataStore.edit { it[KEY_LAYOUT_MODE] = normalizeLayoutMode(mode) }
    }

    suspend fun saveStaticPackages(packages: List<String>) {
        context.dataStore.edit { prefs ->
            val hidden = prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES
            val filtered = packages.filter { it.isNotBlank() && !hidden.contains(it) }.take(6)
            prefs[KEY_STATIC_ORDER] = filtered.joinToString("|")
        }
    }

    suspend fun createGroup(rawName: String) {
        val cleanName = rawName.replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(30)
        if (cleanName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON).toMutableList()
            val id = "group_\${System.currentTimeMillis()}"
            current.add(AppGroupRecord(id = id, name = cleanName, packages = emptyList()))
            prefs[KEY_GROUPS_JSON] = serializeGroups(current)
        }
    }

    suspend fun renameGroup(groupId: String, rawName: String) {
        val cleanName = rawName.replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(30)
        if (cleanName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
                .map { if (it.id == groupId) it.copy(name = cleanName) else it }
            prefs[KEY_GROUPS_JSON] = serializeGroups(current)
        }
    }

    suspend fun deleteGroup(groupId: String) {
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
                .filter { it.id != groupId }
            prefs[KEY_GROUPS_JSON] = serializeGroups(current)
        }
    }

    suspend fun togglePackageInGroup(groupId: String, packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = parseGroups(prefs[KEY_GROUPS_JSON] ?: DEFAULT_GROUPS_JSON)
            val target = current.firstOrNull { it.id == groupId } ?: return@edit
            val alreadyInTarget = target.packages.contains(packageName)
            val updated = current.map { group ->
                when {
                    group.id == groupId -> {
                        val nextPkgs = if (alreadyInTarget) {
                            group.packages.filter { it != packageName }
                        } else {
                            group.packages + packageName
                        }
                        group.copy(packages = nextPkgs)
                    }
                    !alreadyInTarget -> group.copy(packages = group.packages.filter { it != packageName })
                    else -> group
                }
            }
            prefs[KEY_GROUPS_JSON] = serializeGroups(updated)
        }
    }

    suspend fun setAppAlias(packageName: String, rawAlias: String) {
        if (packageName.isBlank()) return
        val cleanAlias = rawAlias.replace(Regex("[\\u0000-\\u001F<>]"), "").trim().take(32)
        context.dataStore.edit { prefs ->
            val current = parseAliases(prefs[KEY_ALIASES_JSON] ?: DEFAULT_ALIASES_JSON).toMutableMap()
            if (cleanAlias.isBlank()) current.remove(packageName) else current[packageName] = cleanAlias
            prefs[KEY_ALIASES_JSON] = serializeAliases(current)
        }
    }

    suspend fun toggleHiddenPackage(packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val currentHidden = (prefs[KEY_HIDDEN_SET] ?: DEFAULT_HIDDEN_PACKAGES).toMutableSet()
            val addedToHidden = currentHidden.add(packageName)
            if (!addedToHidden) currentHidden.remove(packageName)
            prefs[KEY_HIDDEN_SET] = currentHidden

            if (addedToHidden) {
                val staticRaw = prefs[KEY_STATIC_ORDER]
                val currentStatic = if (staticRaw != null) {
                    staticRaw.split("|").filter { it.isNotBlank() }
                } else {
                    DEFAULT_STATIC_PACKAGES
                }
                prefs[KEY_STATIC_ORDER] = currentStatic
                    .filter { it != packageName }
                    .take(6)
                    .joinToString("|")
            }
        }
    }

    suspend fun toggleFrictionPackage(packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = (prefs[KEY_FRICTION_SET] ?: DEFAULT_FRICTION_PACKAGES).toMutableSet()
            if (!current.add(packageName)) current.remove(packageName)
            prefs[KEY_FRICTION_SET] = current
        }
    }

    suspend fun setRequireIntentionPrompt(enabled: Boolean) {
        context.dataStore.edit { it[KEY_REQUIRE_INTENTION] = enabled }
    }

    suspend fun setCooldownMinutes(minutes: Int) {
        context.dataStore.edit { it[KEY_COOLDOWN_MINUTES] = normalizeCooldownMinutes(minutes) }
    }

    suspend fun setWindDownEnabled(enabled: Boolean) {
        context.dataStore.edit { it[KEY_WIND_DOWN_ENABLED] = enabled }
    }

    suspend fun setWindDownHours(startHour: Int, endHour: Int) {
        context.dataStore.edit {
            it[KEY_WIND_DOWN_START] = startHour.coerceIn(0, 23)
            it[KEY_WIND_DOWN_END] = endHour.coerceIn(0, 23)
        }
    }

    suspend fun setWindDownGrayscale(enabled: Boolean) {
        context.dataStore.edit { it[KEY_WIND_DOWN_GRAYSCALE] = enabled }
    }

    suspend fun setWindDownLayoutMode(mode: String) {
        context.dataStore.edit { it[KEY_WIND_DOWN_LAYOUT] = normalizeWindDownLayout(mode) }
    }

    suspend fun setWorkHoursEnabled(enabled: Boolean) {
        context.dataStore.edit { it[KEY_WORK_HOURS_ENABLED] = enabled }
    }

    suspend fun setWorkHours(startHour: Int, endHour: Int) {
        context.dataStore.edit {
            it[KEY_WORK_START] = startHour.coerceIn(0, 23)
            it[KEY_WORK_END] = endHour.coerceIn(0, 23)
        }
    }

    suspend fun toggleWorkHiddenPackage(packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = (prefs[KEY_WORK_HIDDEN_SET] ?: DEFAULT_WORK_HIDDEN_PACKAGES).toMutableSet()
            if (!current.add(packageName)) current.remove(packageName)
            prefs[KEY_WORK_HIDDEN_SET] = current
        }
    }

    suspend fun setShowDailyStatsBanner(enabled: Boolean) {
        context.dataStore.edit { it[KEY_SHOW_DAILY_STATS] = enabled }
    }

    suspend fun setImpulseShieldSeconds(seconds: Int) {
        context.dataStore.edit { it[KEY_IMPULSE_SHIELD_SEC] = normalizeImpulseShieldSeconds(seconds) }
    }

    suspend fun setCalmDigestEnabled(enabled: Boolean) {
        context.dataStore.edit { it[KEY_CALM_DIGEST_ENABLED] = enabled }
    }

    suspend fun toggleDigestUrgentPackage(packageName: String) {
        if (packageName.isBlank()) return
        context.dataStore.edit { prefs ->
            val current = (prefs[KEY_DIGEST_URGENT_SET] ?: DEFAULT_DIGEST_URGENT_PACKAGES).toMutableSet()
            if (!current.add(packageName)) current.remove(packageName)
            prefs[KEY_DIGEST_URGENT_SET] = current
        }
    }

    suspend fun recordAppLaunch(
        packageName: String,
        appLabel: String,
        reason: String?,
        budgetMinutes: Int?
    ) {
        val today = todayDateKey()
        val nowMs = System.currentTimeMillis()
        context.dataStore.edit { prefs ->
            val isSameDay = prefs[KEY_STATS_DATE] == today
            if (!isSameDay) {
                prefs[KEY_STATS_DATE] = today
                prefs[KEY_PAUSES_SAVED] = 0
                prefs[KEY_LOCAL_OPENS_JSON] = "{}"
                prefs[KEY_LAST_LAUNCHED_JSON] = "{}"
                prefs[KEY_INTENTION_LOGS_JSON] = "[]"
            }
            val opens = parseIntMap(prefs[KEY_LOCAL_OPENS_JSON] ?: "{}").toMutableMap()
            opens[packageName] = (opens[packageName] ?: 0) + 1
            val opensObj = JSONObject()
            opens.forEach { (k, v) -> opensObj.put(k, v) }
            prefs[KEY_LOCAL_OPENS_JSON] = opensObj.toString()

            val times = parseLongMap(prefs[KEY_LAST_LAUNCHED_JSON] ?: "{}").toMutableMap()
            times[packageName] = nowMs
            val timesObj = JSONObject()
            times.forEach { (k, v) -> timesObj.put(k, v) }
            prefs[KEY_LAST_LAUNCHED_JSON] = timesObj.toString()

            if (!reason.isNullOrBlank()) {
                val logs = parseIntentions(prefs[KEY_INTENTION_LOGS_JSON] ?: "[]").toMutableList()
                logs.add(
                    0,
                    IntentionLogRecord(
                        packageName = packageName,
                        appLabel = appLabel,
                        reason = reason.trim().take(48),
                        budgetMinutes = budgetMinutes,
                        timestampMs = nowMs
                    )
                )
                prefs[KEY_INTENTION_LOGS_JSON] = serializeIntentions(logs)
            }
        }
    }

    suspend fun recordMindfulPauseSaved() {
        val today = todayDateKey()
        context.dataStore.edit { prefs ->
            val isSameDay = prefs[KEY_STATS_DATE] == today
            val curr = if (isSameDay) prefs[KEY_PAUSES_SAVED] ?: 0 else 0
            prefs[KEY_STATS_DATE] = today
            prefs[KEY_PAUSES_SAVED] = curr + 1
        }
    }

    suspend fun setShowLabels(enabled: Boolean) {
        context.dataStore.edit { it[KEY_SHOW_LABELS] = enabled }
    }

    suspend fun setShowQuickSearch(enabled: Boolean) {
        context.dataStore.edit { it[KEY_SHOW_QUICK_SEARCH] = enabled }
    }

    suspend fun setExcludeStaticFromScrollGrid(exclude: Boolean) {
        context.dataStore.edit { it[KEY_EXCLUDE_STATIC] = exclude }
    }

    suspend fun setGrayscaleMode(enabled: Boolean) {
        context.dataStore.edit { it[KEY_GRAYSCALE_MODE] = enabled }
    }

    suspend fun setMindfulLaunchDelay(enabled: Boolean) {
        context.dataStore.edit { it[KEY_MINDFUL_DELAY] = enabled }
    }

    suspend fun setMindfulDelaySeconds(seconds: Int) {
        context.dataStore.edit { it[KEY_MINDFUL_DELAY_SECONDS] = normalizeDelaySeconds(seconds) }
    }

    suspend fun setExemptStaticFromDelay(enabled: Boolean) {
        context.dataStore.edit { it[KEY_EXEMPT_STATIC_DELAY] = enabled }
    }

    suspend fun setLockAllSettings(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            val salt = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
            val hash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH
            prefs[KEY_LOCK_ALL_SETTINGS] = enabled && salt.isNotBlank() && hash.isNotBlank()
        }
    }

    suspend fun setWallpaperId(id: String) {
        context.dataStore.edit { it[KEY_WALLPAPER_ID] = findWallpaper(id).id }
    }

    private fun sha256WithSalt(password: String, saltHex: String): ByteArray {
        val digest = MessageDigest.getInstance("SHA-256")
        val payload = (saltHex + ":" + password).toByteArray(Charsets.UTF_8)
        return digest.digest(payload)
    }

    private fun bytesToHex(bytes: ByteArray): String {
        return bytes.joinToString("") { "%02x".format(it) }
    }

    suspend fun setHiddenLockPassword(password: String) {
        if (password.trim().length < 4) return
        val saltBytes = ByteArray(16)
        SecureRandom().nextBytes(saltBytes)
        val saltHex = bytesToHex(saltBytes)
        val hashHex = bytesToHex(sha256WithSalt(password, saltHex))
        context.dataStore.edit { prefs ->
            prefs[KEY_HIDDEN_LOCK_SALT] = saltHex
            prefs[KEY_HIDDEN_LOCK_HASH] = hashHex
        }
    }

    suspend fun clearHiddenLockPassword() {
        context.dataStore.edit { prefs ->
            prefs[KEY_HIDDEN_LOCK_SALT] = ""
            prefs[KEY_HIDDEN_LOCK_HASH] = ""
            prefs[KEY_LOCK_ALL_SETTINGS] = false
        }
    }

    suspend fun verifyHiddenLockPassword(password: String): Boolean {
        val prefs = context.dataStore.data.first()
        val saltHex = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
        val storedHash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH
        if (saltHex.isBlank() || storedHash.isBlank()) return true
        val candidateHash = bytesToHex(sha256WithSalt(password, saltHex))
        return MessageDigest.isEqual(
            candidateHash.toByteArray(Charsets.UTF_8),
            storedHash.toByteArray(Charsets.UTF_8)
        )
    }

    suspend fun addAppWidgetId(appWidgetId: Int, defaultHeightDp: Int = 200) {
        context.dataStore.edit { prefs ->
            val current = parseWidgetEntries(prefs[KEY_WIDGET_IDS].orEmpty()).toMutableList()
            if (current.none { it.id == appWidgetId }) {
                current.add(WidgetEntry(id = appWidgetId, heightDp = defaultHeightDp.coerceIn(100, 420)))
            }
            prefs[KEY_WIDGET_IDS] = serializeWidgetEntries(current)
        }
    }

    suspend fun removeAppWidgetId(appWidgetId: Int) {
        context.dataStore.edit { prefs ->
            val current = parseWidgetEntries(prefs[KEY_WIDGET_IDS].orEmpty())
                .filter { it.id != appWidgetId }
            prefs[KEY_WIDGET_IDS] = serializeWidgetEntries(current)
        }
    }

    suspend fun moveWidget(appWidgetId: Int, delta: Int) {
        context.dataStore.edit { prefs ->
            val current = parseWidgetEntries(prefs[KEY_WIDGET_IDS].orEmpty()).toMutableList()
            val index = current.indexOfFirst { it.id == appWidgetId }
            val target = index + delta
            if (index != -1 && target in current.indices) {
                val moved = current.removeAt(index)
                current.add(target, moved)
                prefs[KEY_WIDGET_IDS] = serializeWidgetEntries(current)
            }
        }
    }

    suspend fun resizeWidget(appWidgetId: Int, heightDp: Int) {
        val clamped = heightDp.coerceIn(100, 420)
        context.dataStore.edit { prefs ->
            val current = parseWidgetEntries(prefs[KEY_WIDGET_IDS].orEmpty())
                .map { if (it.id == appWidgetId) it.copy(heightDp = clamped) else it }
            prefs[KEY_WIDGET_IDS] = serializeWidgetEntries(current)
        }
    }

    suspend fun exportBackupJson(): String {
        val state = preferencesFlow.first()
        val root = JSONObject()
        root.put("version", 2)
        root.put("layoutMode", state.layoutMode)
        root.put("staticPackages", JSONArray(state.staticPackages))
        root.put("hiddenPackages", JSONArray(state.hiddenPackages.toList()))
        root.put("frictionPackages", JSONArray(state.frictionPackages.toList()))
        root.put("requireIntentionPrompt", state.requireIntentionPrompt)
        root.put("cooldownMinutes", state.cooldownMinutes)
        root.put("windDownEnabled", state.windDownEnabled)
        root.put("windDownStartHour", state.windDownStartHour)
        root.put("windDownEndHour", state.windDownEndHour)
        root.put("windDownGrayscale", state.windDownGrayscale)
        root.put("windDownLayoutMode", state.windDownLayoutMode)
        root.put("workHoursEnabled", state.workHoursEnabled)
        root.put("workStartHour", state.workStartHour)
        root.put("workEndHour", state.workEndHour)
        root.put("workHiddenPackages", JSONArray(state.workHiddenPackages.toList()))
        root.put("showDailyStatsBanner", state.showDailyStatsBanner)
        root.put("impulseShieldSeconds", state.impulseShieldSeconds)
        root.put("calmDigestEnabled", state.calmDigestEnabled)
        root.put("digestUrgentPackages", JSONArray(state.digestUrgentPackages.toList()))
        root.put("appGroups", JSONArray(serializeGroups(state.appGroups)))
        root.put("appAliases", JSONObject(state.appAliases))
        root.put("showLabels", state.showLabels)
        root.put("showQuickSearch", state.showQuickSearch)
        root.put("excludeStaticFromScrollGrid", state.excludeStaticFromScrollGrid)
        root.put("grayscaleMode", state.grayscaleMode)
        root.put("mindfulLaunchDelay", state.mindfulLaunchDelay)
        root.put("mindfulDelaySeconds", state.mindfulDelaySeconds)
        root.put("exemptStaticFromDelay", state.exemptStaticFromDelay)
        root.put("lockAllSettingsWithPassword", state.lockAllSettingsWithPassword)
        root.put("wallpaperId", state.wallpaperId)
        return root.toString(2)
    }

    suspend fun importBackupJson(rawJson: String): Boolean {
        return runCatching {
            val root = JSONObject(rawJson)
            val safeMode = normalizeLayoutMode(root.optString("layoutMode", MODE_GRID_ICONS))

            fun readPkgSet(arr: JSONArray?): MutableSet<String> {
                val out = mutableSetOf<String>()
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val pkgName = arr.optString(i).trim()
                        if (pkgName.isNotBlank()) out.add(pkgName)
                    }
                }
                return out
            }

            val hiddenSet = readPkgSet(root.optJSONArray("hiddenPackages"))
            val staticList = mutableListOf<String>()
            val staticArr = root.optJSONArray("staticPackages")
            if (staticArr != null) {
                for (i in 0 until staticArr.length()) {
                    val pkgName = staticArr.optString(i).trim()
                    if (pkgName.isNotBlank() && !hiddenSet.contains(pkgName) && !staticList.contains(pkgName)) {
                        staticList.add(pkgName)
                    }
                }
            }

            val parsedGroups = parseGroups(root.optJSONArray("appGroups")?.toString() ?: "[]")
            val parsedAliases = parseAliases(root.optJSONObject("appAliases")?.toString() ?: "{}")

            context.dataStore.edit { prefs ->
                prefs[KEY_LAYOUT_MODE] = safeMode
                if (staticArr != null) prefs[KEY_STATIC_ORDER] = staticList.take(6).joinToString("|")
                if (root.has("hiddenPackages")) prefs[KEY_HIDDEN_SET] = hiddenSet
                if (root.has("frictionPackages")) prefs[KEY_FRICTION_SET] = readPkgSet(root.optJSONArray("frictionPackages"))
                if (root.has("requireIntentionPrompt")) prefs[KEY_REQUIRE_INTENTION] = root.optBoolean("requireIntentionPrompt", true)
                if (root.has("cooldownMinutes")) prefs[KEY_COOLDOWN_MINUTES] = normalizeCooldownMinutes(root.optInt("cooldownMinutes", 10))
                if (root.has("windDownEnabled")) prefs[KEY_WIND_DOWN_ENABLED] = root.optBoolean("windDownEnabled", false)
                if (root.has("windDownStartHour")) prefs[KEY_WIND_DOWN_START] = root.optInt("windDownStartHour", 21).coerceIn(0, 23)
                if (root.has("windDownEndHour")) prefs[KEY_WIND_DOWN_END] = root.optInt("windDownEndHour", 7).coerceIn(0, 23)
                if (root.has("windDownGrayscale")) prefs[KEY_WIND_DOWN_GRAYSCALE] = root.optBoolean("windDownGrayscale", true)
                if (root.has("windDownLayoutMode")) prefs[KEY_WIND_DOWN_LAYOUT] = normalizeWindDownLayout(root.optString("windDownLayoutMode", "type_to_open"))
                if (root.has("workHoursEnabled")) prefs[KEY_WORK_HOURS_ENABLED] = root.optBoolean("workHoursEnabled", false)
                if (root.has("workStartHour")) prefs[KEY_WORK_START] = root.optInt("workStartHour", 9).coerceIn(0, 23)
                if (root.has("workEndHour")) prefs[KEY_WORK_END] = root.optInt("workEndHour", 17).coerceIn(0, 23)
                if (root.has("workHiddenPackages")) prefs[KEY_WORK_HIDDEN_SET] = readPkgSet(root.optJSONArray("workHiddenPackages"))
                if (root.has("showDailyStatsBanner")) prefs[KEY_SHOW_DAILY_STATS] = root.optBoolean("showDailyStatsBanner", true)
                if (root.has("impulseShieldSeconds")) prefs[KEY_IMPULSE_SHIELD_SEC] = normalizeImpulseShieldSeconds(root.optInt("impulseShieldSeconds", 15))
                if (root.has("calmDigestEnabled")) prefs[KEY_CALM_DIGEST_ENABLED] = root.optBoolean("calmDigestEnabled", true)
                if (root.has("digestUrgentPackages")) prefs[KEY_DIGEST_URGENT_SET] = readPkgSet(root.optJSONArray("digestUrgentPackages"))
                if (root.has("appGroups")) prefs[KEY_GROUPS_JSON] = serializeGroups(parsedGroups)
                if (root.has("appAliases")) prefs[KEY_ALIASES_JSON] = serializeAliases(parsedAliases)
                if (root.has("showLabels")) prefs[KEY_SHOW_LABELS] = root.optBoolean("showLabels", true)
                if (root.has("showQuickSearch")) prefs[KEY_SHOW_QUICK_SEARCH] = root.optBoolean("showQuickSearch", true)
                if (root.has("excludeStaticFromScrollGrid")) prefs[KEY_EXCLUDE_STATIC] = root.optBoolean("excludeStaticFromScrollGrid", true)
                if (root.has("grayscaleMode")) prefs[KEY_GRAYSCALE_MODE] = root.optBoolean("grayscaleMode", false)
                if (root.has("mindfulLaunchDelay")) prefs[KEY_MINDFUL_DELAY] = root.optBoolean("mindfulLaunchDelay", true)
                if (root.has("mindfulDelaySeconds")) prefs[KEY_MINDFUL_DELAY_SECONDS] = normalizeDelaySeconds(root.optInt("mindfulDelaySeconds", 2))
                if (root.has("exemptStaticFromDelay")) prefs[KEY_EXEMPT_STATIC_DELAY] = root.optBoolean("exemptStaticFromDelay", false)
                if (root.has("lockAllSettingsWithPassword")) {
                    val salt = prefs[KEY_HIDDEN_LOCK_SALT] ?: DEFAULT_HIDDEN_LOCK_SALT
                    val hash = prefs[KEY_HIDDEN_LOCK_HASH] ?: DEFAULT_HIDDEN_LOCK_HASH
                    prefs[KEY_LOCK_ALL_SETTINGS] = root.optBoolean("lockAllSettingsWithPassword", false) && salt.isNotBlank() && hash.isNotBlank()
                }
                if (root.has("wallpaperId")) prefs[KEY_WALLPAPER_ID] = findWallpaper(root.optString("wallpaperId", DEFAULT_WALLPAPER_ID)).id
            }
            true
        }.getOrDefault(false)
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/UsageStatsRepository.kt`,
      language: 'kotlin',
      description: 'Reads local Android UsageStatsManager data (foreground time, opens, and unlock events) with safe local fallback',
      content: `package ${pkg}.data

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process
import ${pkg}.model.AppInfo
import ${pkg}.model.AppUsageStat
import ${pkg}.model.IntentionLogRecord
import ${pkg}.model.UsageOverview
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Calendar

class UsageStatsRepository(private val context: Context) {

    fun hasUsageStatsPermission(): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    suspend fun loadTodayOverview(
        installedApps: List<AppInfo>,
        aliases: Map<String, String>,
        localOpens: Map<String, Int>,
        localLastClosedAt: Map<String, Long>,
        pausesSavedToday: Int,
        recentIntentions: List<IntentionLogRecord>
    ): UsageOverview = withContext(Dispatchers.IO) {
        val labelByPkg = installedApps.associate { app ->
            val display = aliases[app.packageName]?.trim()?.takeIf { it.isNotBlank() } ?: app.label
            app.packageName to display
        }
        val selfPkg = context.packageName
        val hasPerm = hasUsageStatsPermission()

        if (!hasPerm) {
            val byPkg = localOpens.mapNotNull { (pkgName, opens) ->
                if (opens <= 0) return@mapNotNull null
                val label = labelByPkg[pkgName] ?: return@mapNotNull null
                pkgName to AppUsageStat(
                    packageName = pkgName,
                    displayName = label,
                    foregroundSeconds = 0L,
                    openCount = opens,
                    lastClosedTimestampMs = localLastClosedAt[pkgName] ?: 0L
                )
            }.toMap()
            return@withContext UsageOverview(
                hasUsagePermission = false,
                unlocksToday = 0,
                pausesSavedToday = pausesSavedToday,
                totalForegroundSeconds = 0L,
                totalOpensToday = byPkg.values.sumOf { it.openCount },
                byPackage = byPkg,
                recentIntentions = recentIntentions
            )
        }

        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val startMs = cal.timeInMillis
        val endMs = System.currentTimeMillis()
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

        val aggregated = runCatching {
            usm.queryAndAggregateUsageStats(startMs, endMs)
        }.getOrDefault(emptyMap())

        val openCounts = mutableMapOf<String, Int>()
        val lastClosed = mutableMapOf<String, Long>()
        var unlockCount = 0

        val resumedType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            UsageEvents.Event.ACTIVITY_RESUMED
        } else {
            @Suppress("DEPRECATION")
            UsageEvents.Event.MOVE_TO_FOREGROUND
        }
        val pausedType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            UsageEvents.Event.ACTIVITY_PAUSED
        } else {
            @Suppress("DEPRECATION")
            UsageEvents.Event.MOVE_TO_BACKGROUND
        }

        runCatching {
            val events = usm.queryEvents(startMs, endMs)
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val pkgName = event.packageName ?: continue
                when (event.eventType) {
                    resumedType -> {
                        if (pkgName != selfPkg) {
                            openCounts[pkgName] = (openCounts[pkgName] ?: 0) + 1
                        }
                    }
                    pausedType -> {
                        if (pkgName != selfPkg) {
                            val prev = lastClosed[pkgName] ?: 0L
                            if (event.timeStamp > prev) lastClosed[pkgName] = event.timeStamp
                        }
                    }
                    else -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && event.eventType == UsageEvents.Event.KEYGUARD_HIDDEN) {
                            unlockCount++
                        }
                    }
                }
            }
        }

        val byPkg = mutableMapOf<String, AppUsageStat>()
        var totalFgSeconds = 0L

        labelByPkg.forEach { (pkgName, display) ->
            val fgSec = (aggregated[pkgName]?.totalTimeInForeground ?: 0L) / 1000L
            val opens = maxOf(openCounts[pkgName] ?: 0, localOpens[pkgName] ?: 0)
            val closedAt = maxOf(lastClosed[pkgName] ?: 0L, localLastClosedAt[pkgName] ?: 0L)
            if (fgSec > 0L || opens > 0) {
                totalFgSeconds += fgSec
                byPkg[pkgName] = AppUsageStat(
                    packageName = pkgName,
                    displayName = display,
                    foregroundSeconds = fgSec,
                    openCount = opens,
                    lastClosedTimestampMs = closedAt
                )
            }
        }

        UsageOverview(
            hasUsagePermission = true,
            unlocksToday = unlockCount,
            pausesSavedToday = pausesSavedToday,
            totalForegroundSeconds = totalFgSeconds,
            totalOpensToday = byPkg.values.sumOf { it.openCount },
            byPackage = byPkg,
            recentIntentions = recentIntentions
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/service/CalmNotificationListenerService.kt`,
      language: 'kotlin',
      description: 'Offline NotificationListenerService that batches non-urgent notifications into the Widget Screen Calm Digest',
      content: `package ${pkg}.service

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.CalmDigestItem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class CalmNotificationListenerService : NotificationListenerService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private val _digestItems = MutableStateFlow<List<CalmDigestItem>>(emptyList())
        val digestItems: StateFlow<List<CalmDigestItem>> = _digestItems.asStateFlow()

        fun dismissItem(key: String) {
            _digestItems.value = _digestItems.value.filterNot { it.key == key }
        }

        fun clearAll() {
            _digestItems.value = emptyList()
        }

        fun isPermissionGranted(context: Context): Boolean {
            val enabled = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ).orEmpty()
            val expected = ComponentName(context, CalmNotificationListenerService::class.java).flattenToString()
            return enabled.split(":").any { it.equals(expected, ignoreCase = true) }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val item = sbn ?: return
        val pkgName = item.packageName ?: return
        if (pkgName == applicationContext.packageName) return

        val notification = item.notification ?: return
        val isOngoing = (notification.flags and Notification.FLAG_ONGOING_EVENT) != 0
        val category = notification.category
        if (isOngoing || category == Notification.CATEGORY_CALL || category == Notification.CATEGORY_ALARM) {
            return
        }

        val extras = notification.extras
        val title = extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (title.isBlank() && text.isBlank()) return

        serviceScope.launch {
            val prefs = LauncherPreferences(applicationContext).preferencesFlow.first()
            if (!prefs.calmDigestEnabled) return@launch
            if (prefs.digestUrgentPackages.contains(pkgName)) return@launch

            val appLabel = runCatching {
                val pm = applicationContext.packageManager
                val appInfo = pm.getApplicationInfo(pkgName, 0)
                pm.getApplicationLabel(appInfo).toString()
            }.getOrElse { pkgName }

            val entry = CalmDigestItem(
                key = item.key,
                packageName = pkgName,
                appLabel = appLabel,
                title = title.ifBlank { appLabel },
                text = text,
                postedAtMs = item.postTime
            )

            _digestItems.value = listOf(entry) + _digestItems.value.filterNot { it.key == item.key }.take(29)
            runCatching { cancelNotification(item.key) }
        }
    }

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/data/AppRepository.kt`,
      language: 'kotlin',
      description: 'Queries personal + Work/Dual profile apps via LauncherApps API with live install/uninstall callbacks',
      content: `package ${pkg}.data

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.UserHandle
import android.os.UserManager
import android.provider.Settings
import androidx.compose.ui.graphics.asImageBitmap
import ${pkg}.model.AppInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class AppRepository(private val context: Context) {

    private val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as LauncherApps
    private val userManager = context.getSystemService(Context.USER_SERVICE) as UserManager

    suspend fun loadLaunchableApps(): List<AppInfo> = withContext(Dispatchers.IO) {
        val pm = context.packageManager
        val selfPackage = context.packageName
        val myUser = Process.myUserHandle()
        val collected = mutableListOf<AppInfo>()

        runCatching {
            userManager.userProfiles.forEach { profile ->
                val serial = userManager.getSerialNumberForUser(profile)
                val isWork = profile != myUser
                val activities = launcherApps.getActivityList(null, profile)
                activities
                    .filter { it.componentName.packageName != selfPackage }
                    .distinctBy { it.componentName.packageName }
                    .forEach { info ->
                        val pkgName = info.componentName.packageName
                        val actName = info.componentName.className
                        val label = info.label?.toString().orEmpty().ifBlank { pkgName }
                        val iconBitmap = runCatching {
                            drawableToBitmap(info.getBadgedIcon(0), 128).asImageBitmap()
                        }.getOrNull()
                        collected.add(
                            AppInfo(
                                packageName = pkgName,
                                activityName = actName,
                                label = label,
                                icon = iconBitmap,
                                userSerial = serial,
                                isWorkProfile = isWork
                            )
                        )
                    }
            }
        }

        if (collected.isEmpty()) {
            val mainIntent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val mySerial = userManager.getSerialNumberForUser(myUser)
            pm.queryIntentActivities(mainIntent, PackageManager.MATCH_ALL)
                .filter { it.activityInfo.packageName != selfPackage }
                .distinctBy { it.activityInfo.packageName }
                .forEach { info ->
                    val pkgName = info.activityInfo.packageName
                    val actName = info.activityInfo.name
                    val label = info.loadLabel(pm).toString()
                    val iconBitmap = runCatching {
                        drawableToBitmap(info.loadIcon(pm), 128).asImageBitmap()
                    }.getOrNull()
                    collected.add(
                        AppInfo(
                            packageName = pkgName,
                            activityName = actName,
                            label = label,
                            icon = iconBitmap,
                            userSerial = mySerial,
                            isWorkProfile = false
                        )
                    )
                }
        }

        collected.sortedBy { it.label.lowercase() }
    }

    fun registerPackageCallback(onChanged: () -> Unit): () -> Unit {
        val callback = object : LauncherApps.Callback() {
            override fun onPackageRemoved(packageName: String?, user: UserHandle?) = onChanged()
            override fun onPackageAdded(packageName: String?, user: UserHandle?) = onChanged()
            override fun onPackageChanged(packageName: String?, user: UserHandle?) = onChanged()
            override fun onPackagesAvailable(packageNames: Array<out String>?, user: UserHandle?, replacing: Boolean) = onChanged()
            override fun onPackagesUnavailable(packageNames: Array<out String>?, user: UserHandle?, replacing: Boolean) = onChanged()
        }
        runCatching {
            launcherApps.registerCallback(callback, Handler(Looper.getMainLooper()))
        }
        return {
            runCatching { launcherApps.unregisterCallback(callback) }
        }
    }

    fun launchApp(app: AppInfo) {
        if (app.packageName.isBlank()) return
        val userHandle = userManager.getUserForSerialNumber(app.userSerial)
        if (userHandle != null && app.activityName.isNotBlank()) {
            val started = runCatching {
                launcherApps.startMainActivity(
                    ComponentName(app.packageName, app.activityName),
                    userHandle,
                    null,
                    null
                )
            }.isSuccess
            if (started) return
        }

        val intent = context.packageManager.getLaunchIntentForPackage(app.packageName) ?: return
        val targetPackage = intent.component?.packageName ?: intent.\`package\`
        if (targetPackage != app.packageName) return
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            // App was uninstalled or disabled
        } catch (_: SecurityException) {
            // Activity is no longer exported
        }
    }

    fun openAppInfo(app: AppInfo) {
        if (app.packageName.isBlank()) return
        val userHandle = userManager.getUserForSerialNumber(app.userSerial)
        if (userHandle != null && app.activityName.isNotBlank()) {
            val started = runCatching {
                launcherApps.startAppDetailsActivity(
                    ComponentName(app.packageName, app.activityName),
                    userHandle,
                    null,
                    null
                )
            }.isSuccess
            if (started) return
        }
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", app.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    fun uninstallApp(packageName: String) {
        if (packageName.isBlank() || packageName == context.packageName) return
        val intent = Intent(Intent.ACTION_DELETE).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    private fun drawableToBitmap(drawable: Drawable, sizePx: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        drawable.setBounds(0, 0, canvas.width, canvas.height)
        drawable.draw(canvas)
        bitmap.prepareToDraw()
        return bitmap
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/LauncherViewModel.kt`,
      language: 'kotlin',
      description: 'Coordinates installed apps, schedule overrides (Wind-Down & Work Focus), usage stats, and digital wellbeing settings',
      content: `package ${pkg}.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import ${pkg}.data.AppRepository
import ${pkg}.data.LauncherPreferences
import ${pkg}.data.UsageStatsRepository
import ${pkg}.model.AppGroupRecord
import ${pkg}.model.AppInfo
import ${pkg}.model.CalmDigestItem
import ${pkg}.model.PastelWallpaperOption
import ${pkg}.model.UsageOverview
import ${pkg}.model.WidgetEntry
import ${pkg}.service.CalmNotificationListenerService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import androidx.compose.runtime.Immutable
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.util.Calendar

@Immutable
data class AppGroupUi(
    val id: String,
    val name: String,
    val apps: List<AppInfo>
)

@Immutable
data class LauncherUiState(
    val layoutMode: String = LauncherPreferences.MODE_GRID_ICONS,
    val effectiveLayoutMode: String = LauncherPreferences.MODE_GRID_ICONS,
    val isWindDownActive: Boolean = false,
    val isWorkHoursActive: Boolean = false,
    val allApps: List<AppInfo> = emptyList(),
    val nonHiddenApps: List<AppInfo> = emptyList(),
    val staticSlots: List<AppInfo?> = List(6) { null },
    val scrollableApps: List<AppInfo> = emptyList(),
    val appGroups: List<AppGroupRecord> = emptyList(),
    val visibleGroups: List<AppGroupUi> = emptyList(),
    val ungroupedGridApps: List<AppInfo> = emptyList(),
    val appAliases: Map<String, String> = emptyMap(),
    val hiddenPackages: Set<String> = emptySet(),
    val frictionPackages: Set<String> = emptySet(),
    val requireIntentionPrompt: Boolean = true,
    val cooldownMinutes: Int = 10,
    val windDownEnabled: Boolean = false,
    val windDownStartHour: Int = 21,
    val windDownEndHour: Int = 7,
    val windDownGrayscale: Boolean = true,
    val windDownLayoutMode: String = LauncherPreferences.MODE_TYPE_TO_OPEN,
    val workHoursEnabled: Boolean = false,
    val workStartHour: Int = 9,
    val workEndHour: Int = 17,
    val workHiddenPackages: Set<String> = emptySet(),
    val showDailyStatsBanner: Boolean = true,
    val impulseShieldSeconds: Int = 15,
    val calmDigestEnabled: Boolean = true,
    val digestUrgentPackages: Set<String> = emptySet(),
    val digestItems: List<CalmDigestItem> = emptyList(),
    val showLabels: Boolean = true,
    val showQuickSearch: Boolean = LauncherPreferences.DEFAULT_SHOW_QUICK_SEARCH,
    val excludeStaticFromScrollGrid: Boolean = true,
    val grayscaleMode: Boolean = LauncherPreferences.DEFAULT_GRAYSCALE_MODE,
    val effectiveGrayscale: Boolean = LauncherPreferences.DEFAULT_GRAYSCALE_MODE,
    val mindfulLaunchDelay: Boolean = LauncherPreferences.DEFAULT_MINDFUL_DELAY,
    val mindfulDelaySeconds: Int = LauncherPreferences.DEFAULT_MINDFUL_DELAY_SECONDS,
    val exemptStaticFromDelay: Boolean = LauncherPreferences.DEFAULT_EXEMPT_STATIC_DELAY,
    val lockAllSettingsWithPassword: Boolean = LauncherPreferences.DEFAULT_LOCK_ALL_SETTINGS,
    val wallpaperOption: PastelWallpaperOption = LauncherPreferences.findWallpaper(LauncherPreferences.DEFAULT_WALLPAPER_ID),
    val hasHiddenPassword: Boolean = false,
    val widgetEntries: List<WidgetEntry> = emptyList(),
    val usageOverview: UsageOverview = UsageOverview(),
    val isLoading: Boolean = true
) {
    fun displayName(app: AppInfo): String {
        val custom = appAliases[app.packageName]?.trim().orEmpty()
        return custom.ifBlank { app.label }
    }
}

private fun isHourInWindow(hour: Int, startHour: Int, endHour: Int): Boolean {
    if (startHour == endHour) return false
    return if (startHour < endHour) hour in startHour until endHour
    else hour >= startHour || hour < endHour
}

class LauncherViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = AppRepository(application)
    private val preferences = LauncherPreferences(application)
    private val usageRepo = UsageStatsRepository(application)

    private val installedAppsFlow = MutableStateFlow<List<AppInfo>>(emptyList())
    private val usageOverviewFlow = MutableStateFlow(UsageOverview())
    private var unregisterPackageCallback: (() -> Unit)? = null

    val uiState: StateFlow<LauncherUiState> = combine(
        installedAppsFlow,
        preferences.preferencesFlow,
        usageOverviewFlow,
        CalmNotificationListenerService.digestItems
    ) { allApps, prefs, usage, digestItems ->
        fun nameOf(app: AppInfo): String =
            prefs.appAliases[app.packageName]?.trim()?.takeIf { it.isNotBlank() } ?: app.label

        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val windDownActive = prefs.windDownEnabled && isHourInWindow(hour, prefs.windDownStartHour, prefs.windDownEndHour)
        val workActive = prefs.workHoursEnabled && isHourInWindow(hour, prefs.workStartHour, prefs.workEndHour)

        val effectiveMode = if (windDownActive && prefs.windDownLayoutMode != "keep") {
            prefs.windDownLayoutMode
        } else {
            prefs.layoutMode
        }
        val effectiveGray = prefs.grayscaleMode || (windDownActive && prefs.windDownGrayscale)
        val workPausedSet = if (workActive) prefs.workHiddenPackages else emptySet()

        val sortedAllApps = allApps.sortedBy { nameOf(it).lowercase() }
        val nonHiddenApps = sortedAllApps.filter { !prefs.hiddenPackages.contains(it.packageName) }
        val activeHomeApps = nonHiddenApps.filter { !workPausedSet.contains(it.packageName) }
        val homeAppsByPkg = activeHomeApps.groupBy { it.packageName }

        val orderedStaticPackages = prefs.staticPackages
            .filter { homeAppsByPkg.containsKey(it) }
            .take(6)

        val slots = List(6) { idx ->
            orderedStaticPackages.getOrNull(idx)?.let { homeAppsByPkg[it]?.firstOrNull() }
        }
        val staticSet = orderedStaticPackages.toSet()

        val scrollList = activeHomeApps
            .filter { app ->
                !prefs.excludeStaticFromScrollGrid || !staticSet.contains(app.packageName)
            }
            .sortedBy { nameOf(it).lowercase() }

        val resolvedGroups = prefs.appGroups.mapNotNull { group ->
            val memberApps = group.packages
                .filter { pkgName ->
                    homeAppsByPkg.containsKey(pkgName) &&
                        (!prefs.excludeStaticFromScrollGrid || !staticSet.contains(pkgName))
                }
                .flatMap { homeAppsByPkg[it].orEmpty() }
                .sortedBy { nameOf(it).lowercase() }
            if (memberApps.isEmpty()) null
            else AppGroupUi(id = group.id, name = group.name, apps = memberApps)
        }
        val groupedPackages = resolvedGroups.flatMap { g -> g.apps.map { it.uniqueKey } }.toSet()
        val ungroupedGrid = scrollList.filter { !groupedPackages.contains(it.uniqueKey) }

        val resolvedUsage = usage.copy(
            pausesSavedToday = prefs.pausesSavedToday,
            recentIntentions = prefs.recentIntentions
        )

        LauncherUiState(
            layoutMode = prefs.layoutMode,
            effectiveLayoutMode = effectiveMode,
            isWindDownActive = windDownActive,
            isWorkHoursActive = workActive,
            allApps = sortedAllApps,
            nonHiddenApps = activeHomeApps,
            staticSlots = slots,
            scrollableApps = scrollList,
            appGroups = prefs.appGroups,
            visibleGroups = resolvedGroups,
            ungroupedGridApps = ungroupedGrid,
            appAliases = prefs.appAliases,
            hiddenPackages = prefs.hiddenPackages,
            frictionPackages = prefs.frictionPackages,
            requireIntentionPrompt = prefs.requireIntentionPrompt,
            cooldownMinutes = prefs.cooldownMinutes,
            windDownEnabled = prefs.windDownEnabled,
            windDownStartHour = prefs.windDownStartHour,
            windDownEndHour = prefs.windDownEndHour,
            windDownGrayscale = prefs.windDownGrayscale,
            windDownLayoutMode = prefs.windDownLayoutMode,
            workHoursEnabled = prefs.workHoursEnabled,
            workStartHour = prefs.workStartHour,
            workEndHour = prefs.workEndHour,
            workHiddenPackages = prefs.workHiddenPackages,
            showDailyStatsBanner = prefs.showDailyStatsBanner,
            impulseShieldSeconds = prefs.impulseShieldSeconds,
            calmDigestEnabled = prefs.calmDigestEnabled,
            digestUrgentPackages = prefs.digestUrgentPackages,
            digestItems = digestItems.filterNot { prefs.digestUrgentPackages.contains(it.packageName) },
            showLabels = prefs.showLabels,
            showQuickSearch = prefs.showQuickSearch,
            excludeStaticFromScrollGrid = prefs.excludeStaticFromScrollGrid,
            grayscaleMode = prefs.grayscaleMode,
            effectiveGrayscale = effectiveGray,
            mindfulLaunchDelay = prefs.mindfulLaunchDelay,
            mindfulDelaySeconds = prefs.mindfulDelaySeconds,
            exemptStaticFromDelay = prefs.exemptStaticFromDelay,
            lockAllSettingsWithPassword = prefs.lockAllSettingsWithPassword,
            wallpaperOption = LauncherPreferences.findWallpaper(prefs.wallpaperId),
            hasHiddenPassword = prefs.hasHiddenPassword,
            widgetEntries = prefs.widgetEntries,
            usageOverview = resolvedUsage,
            isLoading = false
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = LauncherUiState()
    )

    init {
        refreshInstalledApps()
        unregisterPackageCallback = repository.registerPackageCallback {
            refreshInstalledApps()
        }
    }

    override fun onCleared() {
        unregisterPackageCallback?.invoke()
        unregisterPackageCallback = null
        super.onCleared()
    }

    fun refreshInstalledApps() {
        viewModelScope.launch {
            val loaded = repository.loadLaunchableApps()
            installedAppsFlow.value = loaded
            refreshUsageOverview()
        }
    }

    fun refreshUsageOverview() {
        viewModelScope.launch {
            val prefs = preferences.preferencesFlow.first()
            val apps = installedAppsFlow.value
            if (apps.isEmpty()) return@launch
            val next = usageRepo.loadTodayOverview(
                installedApps = apps,
                aliases = prefs.appAliases,
                localOpens = prefs.localOpensToday,
                localLastClosedAt = prefs.localLastLaunchedAt,
                pausesSavedToday = prefs.pausesSavedToday,
                recentIntentions = prefs.recentIntentions
            )
            if (next != usageOverviewFlow.value) {
                usageOverviewFlow.value = next
            }
        }
    }

    fun launchApp(app: AppInfo, reason: String? = null, budgetMinutes: Int? = null) {
        viewModelScope.launch {
            preferences.recordAppLaunch(
                packageName = app.packageName,
                appLabel = uiState.value.displayName(app),
                reason = reason,
                budgetMinutes = budgetMinutes
            )
            refreshUsageOverview()
        }
        repository.launchApp(app)
    }

    fun recordMindfulPauseSaved() {
        viewModelScope.launch {
            preferences.recordMindfulPauseSaved()
            refreshUsageOverview()
        }
    }

    fun openAppInfo(app: AppInfo) = repository.openAppInfo(app)
    fun uninstallApp(packageName: String) = repository.uninstallApp(packageName)

    fun setLayoutMode(mode: String) {
        viewModelScope.launch { preferences.setLayoutMode(mode) }
    }

    fun setStaticSlot(slotIndex: Int, packageName: String) {
        if (slotIndex !in 0..5) return
        if (uiState.value.hiddenPackages.contains(packageName)) return
        viewModelScope.launch {
            val current = uiState.value.staticSlots
                .mapIndexed { idx, app ->
                    if (idx == slotIndex) packageName else app?.packageName.orEmpty()
                }
                .toMutableList()
            val existingIdx = uiState.value.staticSlots.indexOfFirst { it?.packageName == packageName }
            if (existingIdx != -1 && existingIdx != slotIndex) {
                current[existingIdx] = uiState.value.staticSlots[slotIndex]?.packageName.orEmpty()
            }
            preferences.saveStaticPackages(current.filter { it.isNotBlank() })
        }
    }

    fun moveStaticSlot(fromIndex: Int, toIndex: Int) {
        if (fromIndex !in 0..5 || toIndex !in 0..5 || fromIndex == toIndex) return
        viewModelScope.launch {
            val current = uiState.value.staticSlots.map { it?.packageName.orEmpty() }.toMutableList()
            val item = current[fromIndex]
            current[fromIndex] = current[toIndex]
            current[toIndex] = item
            preferences.saveStaticPackages(current.filter { it.isNotBlank() })
        }
    }

    fun createGroup(name: String) = viewModelScope.launch { preferences.createGroup(name) }
    fun renameGroup(groupId: String, newName: String) = viewModelScope.launch { preferences.renameGroup(groupId, newName) }
    fun deleteGroup(groupId: String) = viewModelScope.launch { preferences.deleteGroup(groupId) }
    fun toggleAppInGroup(groupId: String, packageName: String) = viewModelScope.launch { preferences.togglePackageInGroup(groupId, packageName) }
    fun setAppAlias(packageName: String, alias: String) = viewModelScope.launch { preferences.setAppAlias(packageName, alias) }
    fun toggleHiddenApp(packageName: String) = viewModelScope.launch { preferences.toggleHiddenPackage(packageName) }
    fun toggleFrictionApp(packageName: String) = viewModelScope.launch { preferences.toggleFrictionPackage(packageName) }
    fun setRequireIntentionPrompt(enabled: Boolean) = viewModelScope.launch { preferences.setRequireIntentionPrompt(enabled) }
    fun setCooldownMinutes(minutes: Int) = viewModelScope.launch { preferences.setCooldownMinutes(minutes) }
    fun setWindDownEnabled(enabled: Boolean) = viewModelScope.launch { preferences.setWindDownEnabled(enabled) }
    fun setWindDownHours(startHour: Int, endHour: Int) = viewModelScope.launch { preferences.setWindDownHours(startHour, endHour) }
    fun setWindDownGrayscale(enabled: Boolean) = viewModelScope.launch { preferences.setWindDownGrayscale(enabled) }
    fun setWindDownLayoutMode(mode: String) = viewModelScope.launch { preferences.setWindDownLayoutMode(mode) }
    fun setWorkHoursEnabled(enabled: Boolean) = viewModelScope.launch { preferences.setWorkHoursEnabled(enabled) }
    fun setWorkHours(startHour: Int, endHour: Int) = viewModelScope.launch { preferences.setWorkHours(startHour, endHour) }
    fun toggleWorkHiddenApp(packageName: String) = viewModelScope.launch { preferences.toggleWorkHiddenPackage(packageName) }
    fun setShowDailyStatsBanner(enabled: Boolean) = viewModelScope.launch { preferences.setShowDailyStatsBanner(enabled) }
    fun setImpulseShieldSeconds(seconds: Int) = viewModelScope.launch { preferences.setImpulseShieldSeconds(seconds) }
    fun setCalmDigestEnabled(enabled: Boolean) = viewModelScope.launch { preferences.setCalmDigestEnabled(enabled) }
    fun toggleDigestUrgentApp(packageName: String) = viewModelScope.launch { preferences.toggleDigestUrgentPackage(packageName) }

    fun setShowLabels(enabled: Boolean) = viewModelScope.launch { preferences.setShowLabels(enabled) }
    fun setShowQuickSearch(enabled: Boolean) = viewModelScope.launch { preferences.setShowQuickSearch(enabled) }
    fun setExcludeStaticFromScrollGrid(exclude: Boolean) = viewModelScope.launch { preferences.setExcludeStaticFromScrollGrid(exclude) }
    fun setGrayscaleMode(enabled: Boolean) = viewModelScope.launch { preferences.setGrayscaleMode(enabled) }
    fun setMindfulLaunchDelay(enabled: Boolean) = viewModelScope.launch { preferences.setMindfulLaunchDelay(enabled) }
    fun setMindfulDelaySeconds(seconds: Int) = viewModelScope.launch { preferences.setMindfulDelaySeconds(seconds) }
    fun setExemptStaticFromDelay(enabled: Boolean) = viewModelScope.launch { preferences.setExemptStaticFromDelay(enabled) }
    fun setLockAllSettings(enabled: Boolean) = viewModelScope.launch { preferences.setLockAllSettings(enabled) }
    fun setWallpaperId(id: String) = viewModelScope.launch { preferences.setWallpaperId(id) }
    fun setHiddenPassword(password: String) = viewModelScope.launch { preferences.setHiddenLockPassword(password) }
    fun clearHiddenPassword() = viewModelScope.launch { preferences.clearHiddenLockPassword() }

    fun verifyHiddenPassword(password: String, onResult: (Boolean) -> Unit) {
        viewModelScope.launch {
            onResult(preferences.verifyHiddenLockPassword(password))
        }
    }

    fun addWidgetId(widgetId: Int, defaultHeightDp: Int = 200) = viewModelScope.launch { preferences.addAppWidgetId(widgetId, defaultHeightDp) }
    fun removeWidgetId(widgetId: Int) = viewModelScope.launch { preferences.removeAppWidgetId(widgetId) }
    fun moveWidget(widgetId: Int, delta: Int) = viewModelScope.launch { preferences.moveWidget(widgetId, delta) }
    fun resizeWidget(widgetId: Int, heightDp: Int) = viewModelScope.launch { preferences.resizeWidget(widgetId, heightDp) }
    fun dismissDigestItem(key: String) = CalmNotificationListenerService.dismissItem(key)
    fun clearDigest() = CalmNotificationListenerService.clearAll()
    suspend fun exportBackupJson(): String = preferences.exportBackupJson()
    suspend fun importBackupJson(rawJson: String): Boolean = preferences.importBackupJson(rawJson)
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/LauncherRoot.kt`,
      language: 'kotlin',
      description: 'Two-page horizontal pager with Wind-Down effective greyscale, Settings lock, and direct jump to Habits',
      content: `package ${pkg}.ui

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetProviderInfo
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import kotlinx.coroutines.launch

@Composable
fun LauncherRoot(
    viewModel: LauncherViewModel,
    appWidgetHost: AppWidgetHost,
    onRequestAddAppWidget: (AppWidgetProviderInfo) -> Unit,
    onRequestDeleteAppWidget: (Int) -> Unit,
    onRequestPickLockScreenImage: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var showSettings by remember { mutableStateOf(false) }
    var showSettingsUnlockDialog by remember { mutableStateOf(false) }
    var settingsPwdInput by remember { mutableStateOf("") }
    var settingsPwdError by remember { mutableStateOf("") }

    val pagerState = rememberPagerState(initialPage = 1, pageCount = { 2 })
    val scope = rememberCoroutineScope()
    val view = LocalView.current
    val isSystemDark = isSystemInDarkTheme()

    val currentPage by remember { derivedStateOf { pagerState.currentPage } }
    val useLightSystemBars = when {
        showSettings -> !isSystemDark
        currentPage == 0 -> false
        else -> uiState.wallpaperOption.isLight
    }

    SideEffect {
        val window = (view.context as? Activity)?.window ?: return@SideEffect
        val controller = WindowCompat.getInsetsController(window, view)
        controller.isAppearanceLightStatusBars = useLightSystemBars
        controller.isAppearanceLightNavigationBars = useLightSystemBars
    }

    val openSettingsGuarded = remember(uiState.hasHiddenPassword, uiState.lockAllSettingsWithPassword) {
        {
            viewModel.refreshUsageOverview()
            if (uiState.hasHiddenPassword && uiState.lockAllSettingsWithPassword) {
                settingsPwdInput = ""
                settingsPwdError = ""
                showSettingsUnlockDialog = true
            } else {
                showSettings = true
            }
        }
    }

    val grayscaleColorFilter = remember {
        ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })
    }
    val effectiveWallpaperColor = remember(uiState.wallpaperOption.argbHex, uiState.effectiveGrayscale) {
        val raw = Color(uiState.wallpaperOption.argbHex)
        if (!uiState.effectiveGrayscale) raw
        else {
            val lum = 0.2126f * raw.red + 0.7152f * raw.green + 0.0722f * raw.blue
            Color(lum, lum, lum, raw.alpha)
        }
    }

    BackHandler(enabled = showSettings || currentPage == 0) {
        when {
            showSettings -> showSettings = false
            currentPage == 0 -> scope.launch { pagerState.animateScrollToPage(1) }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(effectiveWallpaperColor)
    ) {
        if (showSettings) {
            SettingsScreen(
                uiState = uiState,
                onBack = { showSettings = false },
                onRefreshUsage = viewModel::refreshUsageOverview,
                onSelectLayoutMode = viewModel::setLayoutMode,
                onSelectStaticSlot = viewModel::setStaticSlot,
                onMoveStaticSlot = viewModel::moveStaticSlot,
                onCreateGroup = viewModel::createGroup,
                onRenameGroup = viewModel::renameGroup,
                onDeleteGroup = viewModel::deleteGroup,
                onToggleAppInGroup = viewModel::toggleAppInGroup,
                onSetAppAlias = viewModel::setAppAlias,
                onToggleHidden = viewModel::toggleHiddenApp,
                onToggleFriction = viewModel::toggleFrictionApp,
                onSetRequireIntentionPrompt = viewModel::setRequireIntentionPrompt,
                onSetCooldownMinutes = viewModel::setCooldownMinutes,
                onSetWindDownEnabled = viewModel::setWindDownEnabled,
                onSetWindDownHours = viewModel::setWindDownHours,
                onSetWindDownGrayscale = viewModel::setWindDownGrayscale,
                onSetWindDownLayoutMode = viewModel::setWindDownLayoutMode,
                onSetWorkHoursEnabled = viewModel::setWorkHoursEnabled,
                onSetWorkHours = viewModel::setWorkHours,
                onToggleWorkHiddenApp = viewModel::toggleWorkHiddenApp,
                onSetShowDailyStatsBanner = viewModel::setShowDailyStatsBanner,
                onSetImpulseShieldSeconds = viewModel::setImpulseShieldSeconds,
                onSetCalmDigestEnabled = viewModel::setCalmDigestEnabled,
                onToggleDigestUrgentApp = viewModel::toggleDigestUrgentApp,
                onSetHiddenPassword = viewModel::setHiddenPassword,
                onClearHiddenPassword = viewModel::clearHiddenPassword,
                onVerifyHiddenPassword = viewModel::verifyHiddenPassword,
                onSetLockAllSettings = viewModel::setLockAllSettings,
                onSetShowLabels = viewModel::setShowLabels,
                onSetExcludeStatic = viewModel::setExcludeStaticFromScrollGrid,
                onSetGrayscaleMode = viewModel::setGrayscaleMode,
                onSetMindfulDelay = viewModel::setMindfulLaunchDelay,
                onSetMindfulDelaySeconds = viewModel::setMindfulDelaySeconds,
                onSetExemptStaticDelay = viewModel::setExemptStaticFromDelay,
                onSelectWallpaper = viewModel::setWallpaperId,
                onPickLockScreenImage = onRequestPickLockScreenImage,
                onExportBackupJson = viewModel::exportBackupJson,
                onImportBackupJson = viewModel::importBackupJson
            )
        } else {
            HorizontalPager(
                state = pagerState,
                beyondViewportPageCount = 1,
                modifier = Modifier.fillMaxSize()
            ) { page ->
                when (page) {
                    0 -> WidgetScreen(
                        uiState = uiState,
                        appWidgetHost = appWidgetHost,
                        onRequestAddAppWidget = onRequestAddAppWidget,
                        onRemoveWidget = { widgetId ->
                            onRequestDeleteAppWidget(widgetId)
                            viewModel.removeWidgetId(widgetId)
                        },
                        onMoveWidget = viewModel::moveWidget,
                        onResizeWidget = viewModel::resizeWidget,
                        onDismissDigestItem = viewModel::dismissDigestItem,
                        onClearDigest = viewModel::clearDigest,
                        onBackToHome = {
                            scope.launch { pagerState.animateScrollToPage(1) }
                        }
                    )
                    1 -> HomeScreen(
                        uiState = uiState,
                        iconColorFilter = if (uiState.effectiveGrayscale) grayscaleColorFilter else null,
                        onLaunchApp = viewModel::launchApp,
                        onRecordMindfulCancel = viewModel::recordMindfulPauseSaved,
                        onOpenAppInfo = viewModel::openAppInfo,
                        onUninstallApp = viewModel::uninstallApp,
                        onHideApp = viewModel::toggleHiddenApp,
                        onToggleFriction = viewModel::toggleFrictionApp,
                        onSetAppAlias = viewModel::setAppAlias,
                        onRenameGroup = viewModel::renameGroup,
                        onOpenSettings = openSettingsGuarded
                    )
                }
            }
        }
    }

    if (showSettingsUnlockDialog) {
        AlertDialog(
            onDismissRequest = { showSettingsUnlockDialog = false },
            title = { Text("Unlock Launcher Settings") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Enter your password to access Launcher Settings.",
                        fontSize = 13.sp
                    )
                    OutlinedTextField(
                        value = settingsPwdInput,
                        onValueChange = {
                            settingsPwdInput = it
                            settingsPwdError = ""
                        },
                        label = { Text("Password") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (settingsPwdError.isNotBlank()) {
                        Text(text = settingsPwdError, color = Color(0xFFDC2626), fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.verifyHiddenPassword(settingsPwdInput) { ok ->
                            if (ok) {
                                showSettingsUnlockDialog = false
                                settingsPwdInput = ""
                                settingsPwdError = ""
                                showSettings = true
                            } else {
                                settingsPwdError = "Incorrect password"
                            }
                        }
                    }
                ) {
                    Text("Unlock")
                }
            },
            dismissButton = {
                TextButton(onClick = { showSettingsUnlockDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/HomeScreen.kt`,
      language: 'kotlin',
      description: 'Home Screen with Icons (6x4), Names-Only, and Type-to-Open modes, daily awareness line, cooldown gate, intention prompt, and mindful delay',
      content: `package ${pkg}.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppInfo
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.ceil

private sealed interface GridCellItem {
    data class GroupItem(val group: AppGroupUi) : GridCellItem
    data class AppItem(val app: AppInfo, val displayName: String) : GridCellItem
}

private data class TextRowItem(
    val app: AppInfo,
    val displayLabel: String
)

private data class CooldownGateState(
    val app: AppInfo,
    val minsAgo: Int,
    val minsLeft: Int
)

fun formatCompactDuration(totalSeconds: Long): String {
    val sec = totalSeconds.coerceAtLeast(0L)
    if (sec == 0L) return "0m"
    if (sec < 60L) return "\${sec}s"
    val minsTotal = sec / 60L
    val hours = minsTotal / 60L
    val mins = minsTotal % 60L
    return when {
        hours > 0 && mins > 0 -> "\${hours}h \${mins}m"
        hours > 0 -> "\${hours}h"
        else -> "\${mins}m"
    }
}

@OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(
    uiState: LauncherUiState,
    iconColorFilter: ColorFilter?,
    onLaunchApp: (AppInfo, String?, Int?) -> Unit,
    onRecordMindfulCancel: () -> Unit,
    onOpenAppInfo: (AppInfo) -> Unit,
    onUninstallApp: (String) -> Unit,
    onHideApp: (String) -> Unit,
    onToggleFriction: (String) -> Unit,
    onSetAppAlias: (String, String) -> Unit,
    onRenameGroup: (String, String) -> Unit,
    onOpenSettings: () -> Unit
) {
    val dateFormatter = remember { SimpleDateFormat("EEE, MMM d", Locale.getDefault()) }
    val dateLabel = remember(uiState.usageOverview.totalOpensToday, uiState.usageOverview.unlocksToday) {
        dateFormatter.format(Date())
    }
    val isLight = uiState.wallpaperOption.isLight
    val contentColor = if (isLight) Color(0xFF0F172A) else Color.White

    var searchQuery by remember { mutableStateOf("") }
    var cooldownGate by remember { mutableStateOf<CooldownGateState?>(null) }
    var pendingLaunchApp by remember { mutableStateOf<AppInfo?>(null) }
    var pendingNeedsDelay by remember { mutableStateOf(false) }
    var pendingNeedsIntention by remember { mutableStateOf(false) }
    var remainingMs by remember { mutableIntStateOf(2000) }
    var intentionText by remember { mutableStateOf("") }
    var intentionBudgetMinutes by remember { mutableStateOf<Int?>(5) }

    var menuApp by remember { mutableStateOf<AppInfo?>(null) }
    var renamingApp by remember { mutableStateOf<AppInfo?>(null) }
    var aliasInput by remember { mutableStateOf("") }
    var menuGroup by remember { mutableStateOf<AppGroupUi?>(null) }
    var renamingGroup by remember { mutableStateOf<AppGroupUi?>(null) }
    var groupRenameInput by remember { mutableStateOf("") }

    val totalDelayMs = (uiState.mindfulDelaySeconds.coerceIn(1, 5)) * 1000
    val isTypeToOpen = uiState.effectiveLayoutMode == LauncherPreferences.MODE_TYPE_TO_OPEN

    LaunchedEffect(isTypeToOpen) {
        if (!isTypeToOpen) {
            searchQuery = ""
        }
    }

    LaunchedEffect(pendingLaunchApp?.uniqueKey, pendingNeedsDelay, pendingNeedsIntention, totalDelayMs) {
        val target = pendingLaunchApp ?: return@LaunchedEffect
        if (!pendingNeedsDelay) {
            remainingMs = 0
            return@LaunchedEffect
        }
        var left = totalDelayMs
        remainingMs = left
        while (left > 0) {
            delay(50L)
            left = (left - 50).coerceAtLeast(0)
            remainingMs = left
        }
        if (!pendingNeedsIntention) {
            pendingLaunchApp = null
            onLaunchApp(target, null, null)
        }
    }

    val proceedToDelayOrIntention: (AppInfo) -> Unit = { app ->
        val isStaticApp = uiState.staticSlots.any { it?.uniqueKey == app.uniqueKey }
        val isFriction = uiState.frictionPackages.contains(app.packageName)
        val needsDelay = uiState.mindfulLaunchDelay && !(uiState.exemptStaticFromDelay && isStaticApp)
        val needsIntention = isFriction && uiState.requireIntentionPrompt
        if (!needsDelay && !needsIntention) {
            onLaunchApp(app, null, null)
        } else {
            intentionText = ""
            intentionBudgetMinutes = 5
            pendingNeedsDelay = needsDelay
            pendingNeedsIntention = needsIntention
            remainingMs = if (needsDelay) totalDelayMs else 0
            pendingLaunchApp = app
        }
    }

    val requestLaunch: (AppInfo) -> Unit = { app ->
        val isFriction = uiState.frictionPackages.contains(app.packageName)
        val stat = uiState.usageOverview.byPackage[app.packageName]
        val lastClosed = stat?.lastClosedTimestampMs ?: 0L
        if (isFriction && uiState.cooldownMinutes > 0 && lastClosed > 0L) {
            val elapsedMs = System.currentTimeMillis() - lastClosed
            val cooldownMs = uiState.cooldownMinutes * 60_000L
            if (elapsedMs in 0 until cooldownMs) {
                cooldownGate = CooldownGateState(
                    app = app,
                    minsAgo = (elapsedMs / 60_000L).toInt().coerceAtLeast(0),
                    minsLeft = ceil((cooldownMs - elapsedMs) / 60_000.0).toInt().coerceAtLeast(1)
                )
            } else {
                proceedToDelayOrIntention(app)
            }
        } else {
            proceedToDelayOrIntention(app)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .pointerInput(Unit) {
                    detectTapGestures(onLongPress = { onOpenSettings() })
                }
                .padding(horizontal = 6.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                val scheduleTag = buildString {
                    if (uiState.isWindDownActive) append(" · Wind-Down")
                    if (uiState.isWorkHoursActive) append(" · Work Focus")
                }
                Text(
                    text = dateLabel + scheduleTag,
                    color = contentColor.copy(alpha = 0.92f),
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium
                )
                if (uiState.showDailyStatsBanner) {
                    val u = uiState.usageOverview
                    val statsText = if (u.hasUsagePermission) {
                        "\${u.unlocksToday} unlocks · \${formatCompactDuration(u.totalForegroundSeconds)} today"
                    } else {
                        "\${u.totalOpensToday} app opens · \${u.pausesSavedToday} pauses saved"
                    }
                    Text(
                        text = statsText,
                        color = contentColor.copy(alpha = 0.68f),
                        fontSize = 11.sp,
                        modifier = Modifier.clickable { onOpenSettings() }
                    )
                }
            }
            IconButton(
                onClick = onOpenSettings,
                modifier = Modifier.size(36.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Settings,
                    contentDescription = "Launcher Settings",
                    tint = contentColor.copy(alpha = 0.85f),
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        if (isTypeToOpen) {
            val searchBg = if (isLight) Color(0xFF0F172A).copy(alpha = 0.08f) else Color.White.copy(alpha = 0.14f)
            val searchBorder = if (isLight) Color(0xFF0F172A).copy(alpha = 0.14f) else Color.White.copy(alpha = 0.22f)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 4.dp, vertical = 4.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(searchBg)
                    .border(1.dp, searchBorder, RoundedCornerShape(12.dp))
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Search,
                    contentDescription = null,
                    tint = contentColor.copy(alpha = 0.65f),
                    modifier = Modifier.size(16.dp)
                )
                Box(modifier = Modifier.weight(1f)) {
                    if (searchQuery.isEmpty()) {
                        Text(
                            text = "Type app name to open...",
                            color = contentColor.copy(alpha = 0.50f),
                            fontSize = 13.sp
                        )
                    }
                    BasicTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        singleLine = true,
                        textStyle = TextStyle(
                            color = contentColor,
                            fontSize = 13.sp
                        ),
                        cursorBrush = SolidColor(contentColor),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                if (searchQuery.isNotEmpty()) {
                    Icon(
                        imageVector = Icons.Outlined.Close,
                        contentDescription = "Clear search",
                        tint = contentColor.copy(alpha = 0.70f),
                        modifier = Modifier
                            .size(16.dp)
                            .clickable { searchQuery = "" }
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(4.dp))

        when (uiState.effectiveLayoutMode) {
            LauncherPreferences.MODE_TEXT_ONLY -> TextOnlyHomeLayout(
                uiState = uiState,
                isLight = isLight,
                onAppClick = requestLaunch,
                onAppLongClick = { menuApp = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
            LauncherPreferences.MODE_TYPE_TO_OPEN -> TypeToOpenHomeLayout(
                uiState = uiState,
                isLight = isLight,
                searchQuery = searchQuery,
                onAppClick = { app ->
                    searchQuery = ""
                    requestLaunch(app)
                },
                onAppLongClick = { menuApp = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
            else -> IconGridHomeLayout(
                uiState = uiState,
                isLight = isLight,
                iconColorFilter = iconColorFilter,
                onAppClick = requestLaunch,
                onAppLongClick = { menuApp = it },
                onGroupLongClick = { menuGroup = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
            )
        }
    }

    val gate = cooldownGate
    if (gate != null) {
        val stat = uiState.usageOverview.byPackage[gate.app.packageName]
        AlertDialog(
            onDismissRequest = { cooldownGate = null },
            title = { Text("\${uiState.displayName(gate.app)} in Cooldown") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "\${if (gate.minsAgo == 0) "Closed just now." else "Closed \${gate.minsAgo}m ago."} \${gate.minsLeft}m left in your \${uiState.cooldownMinutes}m cooldown.",
                        fontSize = 13.sp
                    )
                    if (stat != null) {
                        Text(
                            text = "Opened \${stat.openCount}× today · \${formatCompactDuration(stat.foregroundSeconds)} used",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onRecordMindfulCancel()
                        cooldownGate = null
                    }
                ) {
                    Text("Stay Off")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        val target = gate.app
                        cooldownGate = null
                        proceedToDelayOrIntention(target)
                    }
                ) {
                    Text("Open Anyway")
                }
            }
        )
    }

    val delayedApp = pendingLaunchApp
    if (delayedApp != null) {
        val secondsLeft = ceil(remainingMs / 1000.0).toInt().coerceAtLeast(1)
        val progress = if (pendingNeedsDelay && totalDelayMs > 0) {
            ((totalDelayMs - remainingMs).toFloat() / totalDelayMs.toFloat()).coerceIn(0f, 1f)
        } else 1f
        val delayedLabel = uiState.displayName(delayedApp)
        val stat = uiState.usageOverview.byPackage[delayedApp.packageName]

        Dialog(
            onDismissRequest = {
                onRecordMindfulCancel()
                pendingLaunchApp = null
            }
        ) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 6.dp
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (delayedApp.icon != null) {
                        Image(
                            bitmap = delayedApp.icon,
                            contentDescription = delayedLabel,
                            modifier = Modifier.size(48.dp)
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        text = "Opening \$delayedLabel",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center
                    )
                    if (stat != null) {
                        Text(
                            text = "\${stat.openCount} opens · \${formatCompactDuration(stat.foregroundSeconds)} today",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (pendingNeedsDelay) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = if (remainingMs > 0) "Take a breath · \${secondsLeft}s" else "Ready when you are",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        LinearProgressIndicator(
                            progress = { progress },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                        )
                    }

                    if (pendingNeedsIntention) {
                        Spacer(modifier = Modifier.height(14.dp))
                        Text(
                            text = "Why are you opening this app?",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        FlowRow(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf("Quick lookup", "Reply", "Check schedule", "Break").forEach { chip ->
                                FilterChip(
                                    selected = intentionText == chip,
                                    onClick = { intentionText = chip },
                                    label = { Text(chip, fontSize = 12.sp) }
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        OutlinedTextField(
                            value = intentionText,
                            onValueChange = { intentionText = it.take(48) },
                            label = { Text("Intention (optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Budget:", fontSize = 12.sp)
                            listOf(1, 5, 10, null).forEach { mins ->
                                FilterChip(
                                    selected = intentionBudgetMinutes == mins,
                                    onClick = { intentionBudgetMinutes = mins },
                                    label = { Text(if (mins != null) "\${mins}m" else "Off", fontSize = 11.sp) }
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Button(
                            enabled = remainingMs <= 0,
                            onClick = {
                                val reason = intentionText.trim().ifBlank { "Mindful open" }
                                val budget = intentionBudgetMinutes
                                pendingLaunchApp = null
                                onLaunchApp(delayedApp, reason, budget)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (remainingMs > 0) "Wait \${secondsLeft}s..." else "Continue")
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = {
                            onRecordMindfulCancel()
                            pendingLaunchApp = null
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Cancel & Stay Present")
                    }
                }
            }
        }
    }

    val selectedMenuApp = menuApp
    if (selectedMenuApp != null) {
        val displayTitle = uiState.displayName(selectedMenuApp)
        val hasFriction = uiState.frictionPackages.contains(selectedMenuApp.packageName)
        AlertDialog(
            onDismissRequest = { menuApp = null },
            title = {
                Column {
                    Text(displayTitle, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        text = selectedMenuApp.packageName,
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val target = selectedMenuApp
                                menuApp = null
                                onToggleFriction(target.packageName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.Timer, contentDescription = null)
                        Text(
                            if (hasFriction) "Remove Mindful Friction" else "Add Intention & Cooldown Friction",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val target = selectedMenuApp
                                menuApp = null
                                onOpenAppInfo(target)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.Info, contentDescription = null)
                        Text("App Info", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val target = selectedMenuApp
                                menuApp = null
                                aliasInput = uiState.appAliases[target.packageName].orEmpty()
                                renamingApp = target
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.Edit, contentDescription = null)
                        Text("Rename Display Name", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val pkgName = selectedMenuApp.packageName
                                menuApp = null
                                onUninstallApp(pkgName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            Icons.Outlined.DeleteOutline,
                            contentDescription = null,
                            tint = Color(0xFFDC2626)
                        )
                        Text(
                            "Uninstall",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFFDC2626)
                        )
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val pkgName = selectedMenuApp.packageName
                                menuApp = null
                                onHideApp(pkgName)
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.VisibilityOff, contentDescription = null)
                        Text("Hide App", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { menuApp = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    val targetRenameApp = renamingApp
    if (targetRenameApp != null) {
        AlertDialog(
            onDismissRequest = { renamingApp = null },
            title = { Text("Rename Display Name") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Original name: \${targetRenameApp.label}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = aliasInput,
                        onValueChange = { aliasInput = it.take(32) },
                        label = { Text("Custom label (leave blank for original)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onSetAppAlias(targetRenameApp.packageName, aliasInput)
                        renamingApp = null
                    }
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { renamingApp = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    val selectedMenuGroup = menuGroup
    if (selectedMenuGroup != null) {
        AlertDialog(
            onDismissRequest = { menuGroup = null },
            title = { Text(selectedMenuGroup.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                val target = selectedMenuGroup
                                menuGroup = null
                                groupRenameInput = target.name
                                renamingGroup = target
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.Edit, contentDescription = null)
                        Text("Rename Folder", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                menuGroup = null
                                onOpenSettings()
                            }
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Outlined.FolderOpen, contentDescription = null)
                        Text("Edit Folder Apps in Settings", fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { menuGroup = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    val targetRenameGroup = renamingGroup
    if (targetRenameGroup != null) {
        AlertDialog(
            onDismissRequest = { renamingGroup = null },
            title = { Text("Rename Folder") },
            text = {
                OutlinedTextField(
                    value = groupRenameInput,
                    onValueChange = { groupRenameInput = it.take(30) },
                    label = { Text("Folder name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (groupRenameInput.isNotBlank()) {
                            onRenameGroup(targetRenameGroup.id, groupRenameInput)
                        }
                        renamingGroup = null
                    }
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { renamingGroup = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun IconGridHomeLayout(
    uiState: LauncherUiState,
    isLight: Boolean,
    iconColorFilter: ColorFilter?,
    onAppClick: (AppInfo) -> Unit,
    onAppLongClick: (AppInfo) -> Unit,
    onGroupLongClick: (AppGroupUi) -> Unit,
    modifier: Modifier = Modifier
) {
    var openGroupId by remember { mutableStateOf<String?>(null) }
    val gridState = rememberLazyGridState()
    val gridItems = remember(uiState.visibleGroups, uiState.ungroupedGridApps, uiState.appAliases) {
        buildList(uiState.visibleGroups.size + uiState.ungroupedGridApps.size) {
            uiState.visibleGroups.forEach { add(GridCellItem.GroupItem(it)) }
            uiState.ungroupedGridApps.forEach { add(GridCellItem.AppItem(it, uiState.displayName(it))) }
        }
    }
    val textColor = if (isLight) Color(0xFF0F172A) else Color.White
    val dividerColor = if (isLight) Color(0xFF0F172A).copy(alpha = 0.14f) else Color.White.copy(alpha = 0.16f)

    BoxWithConstraints(modifier = modifier) {
        val rowHeight: Dp = maxHeight / 6f

        Row(modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
            ) {
                for (slotIndex in 0 until 6) {
                    val app = uiState.staticSlots.getOrNull(slotIndex)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(rowHeight),
                        contentAlignment = Alignment.Center
                    ) {
                        if (app != null) {
                            LauncherAppTile(
                                app = app,
                                displayName = uiState.displayName(app),
                                showLabel = uiState.showLabels,
                                textColor = textColor,
                                iconColorFilter = iconColorFilter,
                                onClick = { onAppClick(app) },
                                onLongClick = { onAppLongClick(app) }
                            )
                        }
                    }
                }
            }

            Box(
                modifier = Modifier
                    .padding(vertical = 12.dp)
                    .width(1.dp)
                    .fillMaxHeight()
                    .background(dividerColor)
            )

            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                state = gridState,
                modifier = Modifier
                    .weight(3f)
                    .fillMaxHeight()
            ) {
                items(
                    items = gridItems,
                    key = { item ->
                        when (item) {
                            is GridCellItem.GroupItem -> "group_\${item.group.id}"
                            is GridCellItem.AppItem -> "app_\${item.app.uniqueKey}"
                        }
                    },
                    contentType = { item ->
                        when (item) {
                            is GridCellItem.GroupItem -> "group"
                            is GridCellItem.AppItem -> "app"
                        }
                    }
                ) { item ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(rowHeight),
                        contentAlignment = Alignment.Center
                    ) {
                        when (item) {
                            is GridCellItem.GroupItem -> LauncherGroupTile(
                                group = item.group,
                                showLabel = uiState.showLabels,
                                isLight = isLight,
                                textColor = textColor,
                                iconColorFilter = iconColorFilter,
                                onClick = { openGroupId = item.group.id },
                                onLongClick = { onGroupLongClick(item.group) }
                            )
                            is GridCellItem.AppItem -> LauncherAppTile(
                                app = item.app,
                                displayName = item.displayName,
                                showLabel = uiState.showLabels,
                                textColor = textColor,
                                iconColorFilter = iconColorFilter,
                                onClick = { onAppClick(item.app) },
                                onLongClick = { onAppLongClick(item.app) }
                            )
                        }
                    }
                }
            }
        }
    }

    val openGroup = uiState.visibleGroups.firstOrNull { it.id == openGroupId }
    if (openGroup != null) {
        Dialog(onDismissRequest = { openGroupId = null }) {
            Surface(
                shape = RoundedCornerShape(26.dp),
                color = Color(0xFF141824).copy(alpha = 0.95f),
                tonalElevation = 6.dp
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = openGroup.name,
                                color = Color.White,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "\${openGroup.apps.size} apps",
                                color = Color.White.copy(alpha = 0.65f),
                                fontSize = 12.sp
                            )
                        }
                        IconButton(onClick = { openGroupId = null }) {
                            Icon(Icons.Outlined.Close, contentDescription = "Close Folder", tint = Color.White)
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    LazyVerticalGrid(
                        columns = GridCells.Fixed(3),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 320.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(openGroup.apps, key = { it.uniqueKey }, contentType = { "app" }) { app ->
                            Box(
                                modifier = Modifier.height(86.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                LauncherAppTile(
                                    app = app,
                                    displayName = uiState.displayName(app),
                                    showLabel = true,
                                    textColor = Color.White,
                                    iconColorFilter = iconColorFilter,
                                    onClick = {
                                        openGroupId = null
                                        onAppClick(app)
                                    },
                                    onLongClick = {
                                        openGroupId = null
                                        onAppLongClick(app)
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun LauncherGroupTile(
    group: AppGroupUi,
    showLabel: Boolean,
    isLight: Boolean,
    textColor: Color,
    iconColorFilter: ColorFilter?,
    onClick: () -> Unit,
    onLongClick: () -> Unit
) {
    val folderBg = if (isLight) Color(0xFF0F172A).copy(alpha = 0.10f) else Color.White.copy(alpha = 0.22f)
    val folderBorder = if (isLight) Color(0xFF0F172A).copy(alpha = 0.16f) else Color.White.copy(alpha = 0.25f)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
            .padding(horizontal = 4.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .background(folderBg, RoundedCornerShape(14.dp))
                .border(1.dp, folderBorder, RoundedCornerShape(14.dp))
                .padding(5.dp)
        ) {
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                for (row in 0 until 2) {
                    Row(
                        modifier = Modifier.fillMaxWidth().weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        for (col in 0 until 2) {
                            val app = group.apps.getOrNull(row * 2 + col)
                            Box(
                                modifier = Modifier.weight(1f).fillMaxHeight(),
                                contentAlignment = Alignment.Center
                            ) {
                                if (app?.icon != null) {
                                    Image(
                                        bitmap = app.icon,
                                        contentDescription = null,
                                        colorFilter = iconColorFilter,
                                        filterQuality = FilterQuality.Low,
                                        modifier = Modifier.size(17.dp)
                                    )
                                } else if (app != null) {
                                    Box(
                                        modifier = Modifier
                                            .size(17.dp)
                                            .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(5.dp)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = app.label.take(1).uppercase(),
                                            color = Color.White,
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showLabel) {
            Spacer(modifier = Modifier.height(5.dp))
            Text(
                text = group.name,
                color = textColor,
                fontSize = 11.sp,
                lineHeight = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TextOnlyHomeLayout(
    uiState: LauncherUiState,
    isLight: Boolean,
    onAppClick: (AppInfo) -> Unit,
    onAppLongClick: (AppInfo) -> Unit,
    modifier: Modifier = Modifier
) {
    val listState = rememberLazyListState()
    val textColor = if (isLight) Color(0xFF0F172A) else Color.White
    val rowDivider = if (isLight) Color(0xFF0F172A).copy(alpha = 0.14f) else Color.White.copy(alpha = 0.14f)
    val rows = remember(uiState.scrollableApps, uiState.appAliases) {
        uiState.scrollableApps.map { app ->
            val name = uiState.displayName(app)
            TextRowItem(app = app, displayLabel = if (app.isWorkProfile) "\$name · Work" else name)
        }
    }

    Column(modifier = modifier.padding(horizontal = 6.dp)) {
        LazyColumn(
            state = listState,
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            items(
                items = rows,
                key = { it.app.uniqueKey },
                contentType = { "text_app" }
            ) { row ->
                Text(
                    text = row.displayLabel,
                    color = textColor.copy(alpha = 0.94f),
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .fillMaxWidth()
                        .combinedClickable(
                            onClick = { onAppClick(row.app) },
                            onLongClick = { onAppLongClick(row.app) }
                        )
                        .padding(horizontal = 8.dp, vertical = 10.dp)
                )
                HorizontalDivider(color = rowDivider)
            }
        }

        Column(modifier = Modifier.fillMaxWidth()) {
            for (slotIndex in 0 until 6) {
                val app = uiState.staticSlots.getOrNull(slotIndex)
                val staticLabel = app?.let { uiState.displayName(it) } ?: "Slot \${slotIndex + 1}"
                Text(
                    text = staticLabel,
                    color = textColor.copy(alpha = if (app != null) 0.94f else 0.42f),
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .fillMaxWidth()
                        .combinedClickable(
                            enabled = app != null,
                            onClick = { if (app != null) onAppClick(app) },
                            onLongClick = { if (app != null) onAppLongClick(app) }
                        )
                        .padding(horizontal = 8.dp, vertical = 10.dp)
                )
                if (slotIndex < 5) {
                    HorizontalDivider(color = rowDivider)
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TypeToOpenHomeLayout(
    uiState: LauncherUiState,
    isLight: Boolean,
    searchQuery: String,
    onAppClick: (AppInfo) -> Unit,
    onAppLongClick: (AppInfo) -> Unit,
    modifier: Modifier = Modifier
) {
    val textColor = if (isLight) Color(0xFF0F172A) else Color.White
    val rowDivider = if (isLight) Color(0xFF0F172A).copy(alpha = 0.14f) else Color.White.copy(alpha = 0.14f)
    val normalizedQuery = searchQuery.trim().lowercase()

    val matchingApps = remember(uiState.nonHiddenApps, normalizedQuery, uiState.appAliases) {
        if (normalizedQuery.isBlank()) emptyList()
        else uiState.nonHiddenApps
            .filter { app ->
                uiState.displayName(app).lowercase().contains(normalizedQuery) ||
                    app.label.lowercase().contains(normalizedQuery)
            }
            .map { app ->
                val name = uiState.displayName(app)
                TextRowItem(app = app, displayLabel = if (app.isWorkProfile) "\$name · Work" else name)
            }
    }

    Column(modifier = modifier.padding(horizontal = 6.dp)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            contentAlignment = Alignment.Center
        ) {
            if (normalizedQuery.isBlank()) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.padding(horizontal = 24.dp)
                ) {
                    Text(
                        text = "Type to open any app",
                        color = textColor.copy(alpha = 0.80f),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "\${uiState.nonHiddenApps.size} apps kept out of sight to prevent autopilot scrolling",
                        color = textColor.copy(alpha = 0.55f),
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center
                    )
                }
            } else if (matchingApps.isEmpty()) {
                Text(
                    text = "No apps match \\"\$searchQuery\\"",
                    color = textColor.copy(alpha = 0.65f),
                    fontSize = 13.sp
                )
            } else {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    items(
                        items = matchingApps,
                        key = { it.app.uniqueKey },
                        contentType = { "text_app" }
                    ) { row ->
                        Text(
                            text = row.displayLabel,
                            color = textColor.copy(alpha = 0.94f),
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .fillMaxWidth()
                                .combinedClickable(
                                    onClick = { onAppClick(row.app) },
                                    onLongClick = { onAppLongClick(row.app) }
                                )
                                .padding(horizontal = 8.dp, vertical = 10.dp)
                        )
                        HorizontalDivider(color = rowDivider)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun LauncherAppTile(
    app: AppInfo,
    displayName: String,
    showLabel: Boolean,
    textColor: Color,
    iconColorFilter: ColorFilter?,
    onClick: () -> Unit,
    onLongClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
            .padding(horizontal = 4.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        if (app.icon != null) {
            Image(
                bitmap = app.icon,
                contentDescription = displayName,
                colorFilter = iconColorFilter,
                filterQuality = FilterQuality.Medium,
                modifier = Modifier.size(48.dp)
            )
        } else {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = displayName.take(1).uppercase(),
                    color = Color.White,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        if (showLabel) {
            Spacer(modifier = Modifier.height(5.dp))
            Text(
                text = displayName,
                color = textColor,
                fontSize = 11.sp,
                lineHeight = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/WidgetScreen.kt`,
      language: 'kotlin',
      description: 'Left-to-right swipe Widget Screen with Calm Notification Digest card and resizable AppWidgetHost widgets',
      content: `package ${pkg}.ui

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.NotificationsPaused
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import ${pkg}.service.CalmNotificationListenerService

@Composable
fun WidgetScreen(
    uiState: LauncherUiState,
    appWidgetHost: AppWidgetHost,
    onRequestAddAppWidget: (AppWidgetProviderInfo) -> Unit,
    onRemoveWidget: (Int) -> Unit,
    onMoveWidget: (Int, Int) -> Unit,
    onResizeWidget: (Int, Int) -> Unit,
    onDismissDigestItem: (String) -> Unit,
    onClearDigest: () -> Unit,
    onBackToHome: () -> Unit
) {
    val context = LocalContext.current
    val pm = context.packageManager
    val appWidgetManager = remember { AppWidgetManager.getInstance(context) }
    val scrollState = rememberScrollState()
    var showPickerDialog by remember { mutableStateOf(false) }
    var isEditMode by remember { mutableStateOf(false) }
    val hasNotificationAccess = remember(uiState.calmDigestEnabled) {
        CalmNotificationListenerService.isPermissionGranted(context)
    }

    val availableProviders = remember(showPickerDialog) {
        if (!showPickerDialog) emptyList()
        else appWidgetManager.installedProviders.sortedBy { info ->
            val appName = runCatching {
                val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                pm.getApplicationLabel(appInfo).toString()
            }.getOrElse { info.provider.packageName }
            appName.lowercase()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.45f))
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(scrollState)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "App Widgets",
                    color = Color.White,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Widgets hosted from your installed apps",
                    color = Color.White.copy(alpha = 0.72f),
                    fontSize = 12.sp
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (uiState.widgetEntries.isNotEmpty()) {
                    TextButton(onClick = { isEditMode = !isEditMode }) {
                        Icon(
                            imageVector = Icons.Outlined.Edit,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(text = if (isEditMode) " Done" else " Edit", color = Color.White)
                    }
                }
                TextButton(onClick = onBackToHome) {
                    Text("Home", color = Color.White)
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                        contentDescription = "Back to Home",
                        tint = Color.White
                    )
                }
            }
        }

        if (uiState.calmDigestEnabled) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.14f)),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.NotificationsPaused,
                                contentDescription = null,
                                tint = Color(0xFF7DD3FC),
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Calm Digest (\${uiState.digestItems.size})",
                                color = Color.White,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.sp
                            )
                        }
                        if (!hasNotificationAccess) {
                            TextButton(
                                onClick = {
                                    runCatching {
                                        context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                                    }
                                }
                            ) {
                                Text("Enable Access", color = Color(0xFF7DD3FC), fontSize = 12.sp)
                            }
                        } else if (uiState.digestItems.isNotEmpty()) {
                            TextButton(onClick = onClearDigest) {
                                Text("Clear All", color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
                            }
                        }
                    }

                    if (!hasNotificationAccess) {
                        Text(
                            text = "Grant Notification Access so non-urgent alerts batch here quietly instead of interrupting your day.",
                            color = Color.White.copy(alpha = 0.72f),
                            fontSize = 12.sp
                        )
                    } else if (uiState.digestItems.isEmpty()) {
                        Text(
                            text = "No quiet notifications held right now.",
                            color = Color.White.copy(alpha = 0.72f),
                            fontSize = 12.sp
                        )
                    } else {
                        uiState.digestItems.take(6).forEach { item ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(Color.Black.copy(alpha = 0.22f), RoundedCornerShape(12.dp))
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "\${item.appLabel} · \${item.title}",
                                        color = Color.White,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (item.text.isNotBlank()) {
                                        Text(
                                            text = item.text,
                                            color = Color.White.copy(alpha = 0.75f),
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                IconButton(
                                    onClick = { onDismissDigestItem(item.key) },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.Close,
                                        contentDescription = "Dismiss",
                                        tint = Color.White.copy(alpha = 0.70f),
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (uiState.widgetEntries.isEmpty()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.12f)),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No app widgets added yet. Tap Add Widget from Your Apps below to pick a widget from your own installed apps.",
                    color = Color.White.copy(alpha = 0.85f),
                    fontSize = 13.sp,
                    modifier = Modifier.padding(18.dp)
                )
            }
        }

        uiState.widgetEntries.forEachIndexed { index, entry ->
            val widgetId = entry.id
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            if (info != null) {
                val sourceAppLabel = remember(info.provider.packageName) {
                    runCatching {
                        val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                        pm.getApplicationLabel(appInfo).toString()
                    }.getOrNull()
                }
                val widgetTitle = info.loadLabel(pm)
                val heightDp = entry.heightDp.coerceIn(100, 420)

                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.12f)),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (sourceAppLabel != null) "\$sourceAppLabel · \$widgetTitle" else widgetTitle,
                                color = Color.White.copy(alpha = 0.88f),
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            if (isEditMode) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { onMoveWidget(widgetId, -1) },
                                        enabled = index > 0,
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.ArrowUpward, contentDescription = "Move Up", tint = Color.White.copy(alpha = if (index > 0) 0.9f else 0.3f), modifier = Modifier.size(16.dp))
                                    }
                                    IconButton(
                                        onClick = { onMoveWidget(widgetId, 1) },
                                        enabled = index < uiState.widgetEntries.lastIndex,
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.ArrowDownward, contentDescription = "Move Down", tint = Color.White.copy(alpha = if (index < uiState.widgetEntries.lastIndex) 0.9f else 0.3f), modifier = Modifier.size(16.dp))
                                    }
                                    IconButton(
                                        onClick = { onResizeWidget(widgetId, (heightDp - 40).coerceAtLeast(100)) },
                                        enabled = heightDp > 100,
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.Remove, contentDescription = "Shorter", tint = Color.White.copy(alpha = if (heightDp > 100) 0.9f else 0.3f), modifier = Modifier.size(16.dp))
                                    }
                                    IconButton(
                                        onClick = { onResizeWidget(widgetId, (heightDp + 40).coerceAtMost(420)) },
                                        enabled = heightDp < 420,
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.Add, contentDescription = "Taller", tint = Color.White.copy(alpha = if (heightDp < 420) 0.9f else 0.3f), modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                            IconButton(
                                onClick = { onRemoveWidget(widgetId) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = "Remove Widget",
                                    tint = Color.White.copy(alpha = 0.78f),
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }

                        AndroidView(
                            factory = { ctx ->
                                appWidgetHost.createView(ctx, widgetId, info).apply {
                                    setAppWidget(widgetId, info)
                                    layoutParams = ViewGroup.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.WRAP_CONTENT
                                    )
                                }
                            },
                            update = { hostView ->
                                runCatching {
                                    val opts = Bundle().apply {
                                        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, heightDp)
                                        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, heightDp)
                                    }
                                    hostView.updateAppWidgetOptions(opts)
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(heightDp.dp)
                        )
                    }
                }
            }
        }

        Button(
            onClick = { showPickerDialog = true },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp)
        ) {
            Icon(imageVector = Icons.Outlined.Add, contentDescription = null)
            Text(text = " Add Widget from Your Apps", modifier = Modifier.padding(vertical = 4.dp))
        }
    }

    if (showPickerDialog) {
        AlertDialog(
            onDismissRequest = { showPickerDialog = false },
            title = { Text("Choose App Widget") },
            text = {
                LazyColumn(modifier = Modifier.height(380.dp)) {
                    items(availableProviders, key = { "\${it.provider.packageName}/\${it.provider.className}" }) { info ->
                        val appLabel = runCatching {
                            val appInfo = pm.getApplicationInfo(info.provider.packageName, 0)
                            pm.getApplicationLabel(appInfo).toString()
                        }.getOrElse { info.provider.packageName }
                        val widgetLabel = info.loadLabel(pm)

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    showPickerDialog = false
                                    onRequestAddAppWidget(info)
                                }
                                .padding(vertical = 10.dp, horizontal = 6.dp)
                        ) {
                            Text(text = widgetLabel, fontWeight = FontWeight.Medium, fontSize = 14.sp)
                            Text(text = appLabel, fontSize = 12.sp)
                        }
                        HorizontalDivider()
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showPickerDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/SettingsScreen.kt`,
      language: 'kotlin',
      description: 'On-device Settings menu with Screen Time & App Habits analytics, 3 Home views, Wind-Down/Work schedules, Impulse Shield, and JSON backup',
      content: `package ${pkg}.ui

import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ${pkg}.data.LauncherPreferences
import ${pkg}.model.AppGroupRecord
import ${pkg}.model.AppInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private data class ImpulseShieldAction(
    val description: String,
    val onConfirm: () -> Unit
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    uiState: LauncherUiState,
    onBack: () -> Unit,
    onRefreshUsage: () -> Unit,
    onSelectLayoutMode: (String) -> Unit,
    onSelectStaticSlot: (Int, String) -> Unit,
    onMoveStaticSlot: (Int, Int) -> Unit,
    onCreateGroup: (String) -> Unit,
    onRenameGroup: (String, String) -> Unit,
    onDeleteGroup: (String) -> Unit,
    onToggleAppInGroup: (String, String) -> Unit,
    onSetAppAlias: (String, String) -> Unit,
    onToggleHidden: (String) -> Unit,
    onToggleFriction: (String) -> Unit,
    onSetRequireIntentionPrompt: (Boolean) -> Unit,
    onSetCooldownMinutes: (Int) -> Unit,
    onSetWindDownEnabled: (Boolean) -> Unit,
    onSetWindDownHours: (Int, Int) -> Unit,
    onSetWindDownGrayscale: (Boolean) -> Unit,
    onSetWindDownLayoutMode: (String) -> Unit,
    onSetWorkHoursEnabled: (Boolean) -> Unit,
    onSetWorkHours: (Int, Int) -> Unit,
    onToggleWorkHiddenApp: (String) -> Unit,
    onSetShowDailyStatsBanner: (Boolean) -> Unit,
    onSetImpulseShieldSeconds: (Int) -> Unit,
    onSetCalmDigestEnabled: (Boolean) -> Unit,
    onToggleDigestUrgentApp: (String) -> Unit,
    onSetHiddenPassword: (String) -> Unit,
    onClearHiddenPassword: () -> Unit,
    onVerifyHiddenPassword: (String, (Boolean) -> Unit) -> Unit,
    onSetLockAllSettings: (Boolean) -> Unit,
    onSetShowLabels: (Boolean) -> Unit,
    onSetExcludeStatic: (Boolean) -> Unit,
    onSetGrayscaleMode: (Boolean) -> Unit,
    onSetMindfulDelay: (Boolean) -> Unit,
    onSetMindfulDelaySeconds: (Int) -> Unit,
    onSetExemptStaticDelay: (Boolean) -> Unit,
    onSelectWallpaper: (String) -> Unit,
    onPickLockScreenImage: () -> Unit,
    onExportBackupJson: suspend () -> String,
    onImportBackupJson: suspend (String) -> Boolean
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var pickingSlotIndex by remember { mutableIntStateOf(-1) }
    var editingGroupId by remember { mutableStateOf<String?>(null) }
    var renamingGroup by remember { mutableStateOf<AppGroupRecord?>(null) }
    var renameGroupInput by remember { mutableStateOf("") }
    var renamingApp by remember { mutableStateOf<AppInfo?>(null) }
    var aliasInput by remember { mutableStateOf("") }
    var newGroupName by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }
    var sortUsageBy by remember { mutableStateOf("time") }
    var hiddenDialogMode by remember { mutableStateOf<String?>(null) }
    var targetUnhideApp by remember { mutableStateOf<AppInfo?>(null) }
    var currentPwdInput by remember { mutableStateOf("") }
    var newPwdInput by remember { mutableStateOf("") }
    var confirmPwdInput by remember { mutableStateOf("") }
    var passwordError by remember { mutableStateOf("") }

    var pendingShieldAction by remember { mutableStateOf<ImpulseShieldAction?>(null) }
    var shieldRemainingSeconds by remember { mutableIntStateOf(0) }

    LaunchedEffect(pendingShieldAction) {
        if (pendingShieldAction == null) return@LaunchedEffect
        var left = uiState.impulseShieldSeconds.coerceAtLeast(0)
        shieldRemainingSeconds = left
        while (left > 0) {
            delay(1000L)
            left = (left - 1).coerceAtLeast(0)
            shieldRemainingSeconds = left
        }
    }

    val guardWeakening: (String, () -> Unit) -> Unit = { description, action ->
        if (uiState.impulseShieldSeconds <= 0) {
            action()
        } else {
            pendingShieldAction = ImpulseShieldAction(description = description, onConfirm = action)
        }
    }

    val exportBackupLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val json = onExportBackupJson()
            val ok = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(json.toByteArray(Charsets.UTF_8))
                    } ?: throw IllegalStateException("Unable to open output stream")
                }.isSuccess
            }
            Toast.makeText(context, if (ok) "Backup saved" else "Could not save backup", Toast.LENGTH_SHORT).show()
        }
    }

    val importBackupLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val rawJson = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                }.getOrNull()
            }
            val ok = if (rawJson != null) onImportBackupJson(rawJson) else false
            Toast.makeText(context, if (ok) "Settings restored" else "Invalid JSON backup", Toast.LENGTH_SHORT).show()
        }
    }

    fun closePasswordDialog() {
        hiddenDialogMode = null
        targetUnhideApp = null
        currentPwdInput = ""
        newPwdInput = ""
        confirmPwdInput = ""
        passwordError = ""
    }

    val isDefaultHomeApp = remember {
        runCatching {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME) }
            val resolved = context.packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            resolved?.activityInfo?.packageName == context.packageName
        }.getOrDefault(false)
    }

    val sortedUsageList = remember(uiState.usageOverview, sortUsageBy) {
        val values = uiState.usageOverview.byPackage.values.toList()
        if (sortUsageBy == "opens") {
            values.sortedWith(compareByDescending<${pkg}.model.AppUsageStat> { it.openCount }.thenByDescending { it.foregroundSeconds })
        } else {
            values.sortedWith(compareByDescending<${pkg}.model.AppUsageStat> { it.foregroundSeconds }.thenByDescending { it.openCount })
        }
    }

    val filteredApps = remember(uiState.allApps, uiState.appAliases, searchQuery) {
        if (searchQuery.isBlank()) uiState.allApps
        else uiState.allApps.filter { app ->
            uiState.displayName(app).contains(searchQuery, ignoreCase = true) ||
                app.label.contains(searchQuery, ignoreCase = true) ||
                app.packageName.contains(searchQuery, ignoreCase = true)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Launcher Settings") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(imageVector = Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item {
                Button(
                    onClick = { context.startActivity(Intent(Settings.ACTION_HOME_SETTINGS)) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        if (isDefaultHomeApp) "Default Phone Launcher (Active)"
                        else "Set as Default Phone Launcher"
                    )
                }
                Spacer(modifier = Modifier.height(8.dp))
            }

            // Screen Time & Habits Analytics Section
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Screen Time & App Habits (Today)",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            TextButton(onClick = onRefreshUsage) {
                                Text("Refresh", fontSize = 12.sp)
                            }
                        }
                        if (!uiState.usageOverview.hasUsagePermission) {
                            Text(
                                text = "Grant Usage Access to measure exact screen time and unlock counts locally via UsageStatsManager.",
                                fontSize = 12.sp
                            )
                            OutlinedButton(
                                onClick = {
                                    runCatching {
                                        context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Grant Usage Access")
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text("Screen Time", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(formatCompactDuration(uiState.usageOverview.totalForegroundSeconds), fontWeight = FontWeight.Bold)
                            }
                            Column {
                                Text("Opens", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("\${uiState.usageOverview.totalOpensToday}", fontWeight = FontWeight.Bold)
                            }
                            Column {
                                Text("Unlocks", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("\${uiState.usageOverview.unlocksToday}", fontWeight = FontWeight.Bold)
                            }
                            Column {
                                Text("Pauses Saved", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("\${uiState.usageOverview.pausesSavedToday}", fontWeight = FontWeight.Bold)
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = sortUsageBy == "time",
                                onClick = { sortUsageBy = "time" },
                                label = { Text("Most Time Spent") }
                            )
                            FilterChip(
                                selected = sortUsageBy == "opens",
                                onClick = { sortUsageBy = "opens" },
                                label = { Text("Most Opened") }
                            )
                        }
                        sortedUsageList.take(8).forEach { stat ->
                            val isFriction = uiState.frictionPackages.contains(stat.packageName)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = stat.displayName,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "\${formatCompactDuration(stat.foregroundSeconds)} · \${stat.openCount}× opens",
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                TextButton(
                                    onClick = {
                                        if (isFriction) {
                                            guardWeakening("Remove friction from \${stat.displayName}") {
                                                onToggleFriction(stat.packageName)
                                            }
                                        } else {
                                            onToggleFriction(stat.packageName)
                                        }
                                    }
                                ) {
                                    Text(if (isFriction) "Friction On" else "+ Friction", fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))
            }

            item {
                Text(
                    text = "Home Screen View (3 Modes)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = uiState.layoutMode == LauncherPreferences.MODE_GRID_ICONS,
                        onClick = { onSelectLayoutMode(LauncherPreferences.MODE_GRID_ICONS) },
                        label = { Text("Icons Grid (6×4)") }
                    )
                    FilterChip(
                        selected = uiState.layoutMode == LauncherPreferences.MODE_TEXT_ONLY,
                        onClick = { onSelectLayoutMode(LauncherPreferences.MODE_TEXT_ONLY) },
                        label = { Text("Names Only") }
                    )
                    FilterChip(
                        selected = uiState.layoutMode == LauncherPreferences.MODE_TYPE_TO_OPEN,
                        onClick = { onSelectLayoutMode(LauncherPreferences.MODE_TYPE_TO_OPEN) },
                        label = { Text("Type to Open") }
                    )
                }
                Spacer(modifier = Modifier.height(6.dp))
            }

            item {
                Text(
                    text = "Static 6 Apps & Order",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }

            items(6) { slotIndex ->
                val app = uiState.staticSlots.getOrNull(slotIndex)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { pickingSlotIndex = slotIndex }
                        .padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Slot \${slotIndex + 1}: \${app?.let { uiState.displayName(it) } ?: "Unassigned"}",
                            fontWeight = FontWeight.Medium
                        )
                        Text(text = "Tap to choose app", fontSize = 12.sp)
                    }
                    Row {
                        IconButton(onClick = { onMoveStaticSlot(slotIndex, slotIndex - 1) }, enabled = slotIndex > 0) {
                            Icon(Icons.Outlined.ArrowUpward, contentDescription = "Move Up")
                        }
                        IconButton(onClick = { onMoveStaticSlot(slotIndex, slotIndex + 1) }, enabled = slotIndex < 5) {
                            Icon(Icons.Outlined.ArrowDownward, contentDescription = "Move Down")
                        }
                    }
                }
                HorizontalDivider()
            }

            item {
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "Intentional Friction, Schedules & Shield",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Ask 'Why?' + Timer on friction apps", modifier = Modifier.weight(1f))
                    Switch(
                        checked = uiState.requireIntentionPrompt,
                        onCheckedChange = { next ->
                            if (!next) guardWeakening("Disable Intention Prompts") { onSetRequireIntentionPrompt(false) }
                            else onSetRequireIntentionPrompt(true)
                        }
                    )
                }

                Text("Re-open cooldown loop breaker", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0, 5, 10, 15, 30).forEach { mins ->
                        FilterChip(
                            selected = uiState.cooldownMinutes == mins,
                            onClick = {
                                if (mins < uiState.cooldownMinutes) {
                                    guardWeakening("Lower re-open cooldown") { onSetCooldownMinutes(mins) }
                                } else {
                                    onSetCooldownMinutes(mins)
                                }
                            },
                            label = { Text(if (mins == 0) "Off" else "\${mins}m") }
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Evening Wind-Down (\${uiState.windDownStartHour}:00–\${uiState.windDownEndHour}:00)", modifier = Modifier.weight(1f))
                    Switch(
                        checked = uiState.windDownEnabled,
                        onCheckedChange = { next ->
                            if (!next) guardWeakening("Disable Evening Wind-Down") { onSetWindDownEnabled(false) }
                            else onSetWindDownEnabled(true)
                        }
                    )
                }
                if (uiState.windDownEnabled) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Greyscale during Wind-Down", fontSize = 13.sp)
                        Switch(checked = uiState.windDownGrayscale, onCheckedChange = onSetWindDownGrayscale)
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "keep" to "Keep layout",
                            LauncherPreferences.MODE_TEXT_ONLY to "Names Only",
                            LauncherPreferences.MODE_TYPE_TO_OPEN to "Type to Open"
                        ).forEach { (id, label) ->
                            FilterChip(
                                selected = uiState.windDownLayoutMode == id,
                                onClick = { onSetWindDownLayoutMode(id) },
                                label = { Text(label) }
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Work Focus (\${uiState.workStartHour}:00–\${uiState.workEndHour}:00)", modifier = Modifier.weight(1f))
                    Switch(
                        checked = uiState.workHoursEnabled,
                        onCheckedChange = { next ->
                            if (!next) guardWeakening("Disable Work Focus") { onSetWorkHoursEnabled(false) }
                            else onSetWorkHoursEnabled(true)
                        }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Show daily stats strip on Home", modifier = Modifier.weight(1f))
                    Switch(checked = uiState.showDailyStatsBanner, onCheckedChange = onSetShowDailyStatsBanner)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Calm Notification Digest on Widgets", modifier = Modifier.weight(1f))
                    Switch(checked = uiState.calmDigestEnabled, onCheckedChange = onSetCalmDigestEnabled)
                }

                Text("Settings Impulse Shield wait", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0, 15, 30, 60).forEach { sec ->
                        FilterChip(
                            selected = uiState.impulseShieldSeconds == sec,
                            onClick = {
                                if (sec < uiState.impulseShieldSeconds) {
                                    guardWeakening("Lower Impulse Shield") { onSetImpulseShieldSeconds(sec) }
                                } else {
                                    onSetImpulseShieldSeconds(sec)
                                }
                            },
                            label = { Text(if (sec == 0) "Off" else "\${sec}s") }
                        )
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "App Groups (Icon Mode)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newGroupName,
                        onValueChange = { newGroupName = it.take(30) },
                        label = { Text("New group name") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (newGroupName.isNotBlank()) {
                                onCreateGroup(newGroupName)
                                newGroupName = ""
                            }
                        }
                    ) {
                        Text("Add")
                    }
                }
            }

            items(uiState.appGroups, key = { it.id }) { group ->
                val visibleCount = group.packages.count { !uiState.hiddenPackages.contains(it) }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingGroupId = group.id }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(text = group.name, fontWeight = FontWeight.Medium)
                        Text(text = "\$visibleCount apps · Tap to choose apps", fontSize = 12.sp)
                    }
                    Row {
                        IconButton(onClick = { renameGroupInput = group.name; renamingGroup = group }) {
                            Icon(Icons.Outlined.Edit, contentDescription = "Rename group")
                        }
                        IconButton(onClick = { onDeleteGroup(group.id) }) {
                            Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete group")
                        }
                    }
                }
                HorizontalDivider()
            }

            item {
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Mindful delay before opening apps")
                    Switch(
                        checked = uiState.mindfulLaunchDelay,
                        onCheckedChange = { next ->
                            if (!next) guardWeakening("Disable Mindful Open Delay") { onSetMindfulDelay(false) }
                            else onSetMindfulDelay(true)
                        }
                    )
                }
                if (uiState.mindfulLaunchDelay) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(1, 2, 3, 5).forEach { seconds ->
                            FilterChip(
                                selected = uiState.mindfulDelaySeconds == seconds,
                                onClick = {
                                    if (seconds < uiState.mindfulDelaySeconds) {
                                        guardWeakening("Shorten Mindful Delay") { onSetMindfulDelaySeconds(seconds) }
                                    } else {
                                        onSetMindfulDelaySeconds(seconds)
                                    }
                                },
                                label = { Text("\${seconds}s") }
                            )
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Open Static 6 apps immediately")
                        Switch(checked = uiState.exemptStaticFromDelay, onCheckedChange = onSetExemptStaticDelay)
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Greyscale mode (monochrome)")
                    Switch(checked = uiState.grayscaleMode, onCheckedChange = onSetGrayscaleMode)
                }
                if (uiState.layoutMode == LauncherPreferences.MODE_GRID_ICONS) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Show app labels")
                        Switch(checked = uiState.showLabels, onCheckedChange = onSetShowLabels)
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Keep static 6 out of scroll list")
                    Switch(checked = uiState.excludeStaticFromScrollGrid, onCheckedChange = onSetExcludeStatic)
                }
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "Home Wallpaper (Solid Pastels)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(LauncherPreferences.PASTEL_WALLPAPERS, key = { it.id }) { wp ->
                        val selected = uiState.wallpaperOption.id == wp.id
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onSelectWallpaper(wp.id) }
                                .padding(4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(wp.argbHex))
                                    .border(
                                        width = if (selected) 2.5.dp else 1.dp,
                                        color = if (selected) Color(0xFF2563EB) else Color.Gray.copy(alpha = 0.35f),
                                        shape = RoundedCornerShape(12.dp)
                                    )
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(text = wp.label, fontSize = 11.sp)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedButton(onClick = onPickLockScreenImage, modifier = Modifier.fillMaxWidth()) {
                    Text("Choose Photo from Photos (Lock Screen Only)")
                }
                Spacer(modifier = Modifier.height(14.dp))
                Text(text = "Backup & Restore", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(6.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { exportBackupLauncher.launch("raillauncher-backup.json") }, modifier = Modifier.weight(1f)) {
                        Text("Export JSON")
                    }
                    OutlinedButton(onClick = { importBackupLauncher.launch(arrayOf("application/json", "text/plain")) }, modifier = Modifier.weight(1f)) {
                        Text("Restore JSON")
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
                Text(text = "Apps, Friction & Hidden Apps", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(8.dp))

                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Outlined.Lock, contentDescription = null)
                                Text(
                                    text = if (uiState.hasHiddenPassword) "Password active to remove hidden apps" else "Protect removing hidden apps",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            if (!uiState.hasHiddenPassword) {
                                Button(onClick = {
                                    currentPwdInput = ""; newPwdInput = ""; confirmPwdInput = ""; passwordError = ""
                                    hiddenDialogMode = "set"
                                }) {
                                    Text("Set Password")
                                }
                            } else {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = {
                                        currentPwdInput = ""; newPwdInput = ""; confirmPwdInput = ""; passwordError = ""
                                        hiddenDialogMode = "change"
                                    }) { Text("Change") }
                                    TextButton(onClick = {
                                        currentPwdInput = ""; newPwdInput = ""; confirmPwdInput = ""; passwordError = ""
                                        hiddenDialogMode = "remove_password"
                                    }) { Text("Remove") }
                                }
                            }
                        }

                        if (uiState.hasHiddenPassword) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Also require password to open Launcher Settings",
                                    fontSize = 12.sp,
                                    modifier = Modifier.weight(1f)
                                )
                                Switch(checked = uiState.lockAllSettingsWithPassword, onCheckedChange = onSetLockAllSettings)
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    label = { Text("Search installed apps") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
            }

            items(filteredApps, key = { it.uniqueKey }) { app ->
                val isHidden = uiState.hiddenPackages.contains(app.packageName)
                val isFriction = uiState.frictionPackages.contains(app.packageName)
                val displayLabel = uiState.displayName(app)
                val handleToggleHidden = {
                    if (!isHidden) {
                        onToggleHidden(app.packageName)
                    } else if (uiState.hasHiddenPassword) {
                        targetUnhideApp = app
                        currentPwdInput = ""
                        passwordError = ""
                        hiddenDialogMode = "unhide_password"
                    } else {
                        guardWeakening("Unhide \$displayLabel") {
                            onToggleHidden(app.packageName)
                        }
                    }
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { handleToggleHidden() }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (app.isWorkProfile) "\$displayLabel (Work)" else displayLabel,
                            fontWeight = FontWeight.Medium
                        )
                        Text(text = app.packageName, fontSize = 11.sp)
                    }
                    IconButton(
                        onClick = {
                            if (isFriction) {
                                guardWeakening("Remove friction from \$displayLabel") {
                                    onToggleFriction(app.packageName)
                                }
                            } else {
                                onToggleFriction(app.packageName)
                            }
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Timer,
                            contentDescription = "Toggle friction",
                            tint = if (isFriction) Color(0xFFD97706) else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = {
                            aliasInput = uiState.appAliases[app.packageName].orEmpty()
                            renamingApp = app
                        }
                    ) {
                        Icon(Icons.Outlined.Edit, contentDescription = "Rename display name")
                    }
                    Switch(checked = isHidden, onCheckedChange = { handleToggleHidden() })
                }
            }
        }
    }

    val shield = pendingShieldAction
    if (shield != null) {
        AlertDialog(
            onDismissRequest = { pendingShieldAction = null },
            icon = { Icon(Icons.Outlined.Shield, contentDescription = null) },
            title = { Text("Impulse Shield Active") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Wait before changing: \${shield.description}",
                        fontSize = 13.sp
                    )
                    Text(
                        text = "\${shieldRemainingSeconds}s remaining",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = shieldRemainingSeconds <= 0,
                    onClick = {
                        val fn = shield.onConfirm
                        pendingShieldAction = null
                        fn()
                    }
                ) {
                    Text(if (shieldRemainingSeconds > 0) "Waiting..." else "Confirm Change")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingShieldAction = null }) {
                    Text("Keep Limit")
                }
            }
        )
    }

    if (pickingSlotIndex in 0..5) {
        AlertDialog(
            onDismissRequest = { pickingSlotIndex = -1 },
            title = { Text("Choose App for Slot \${pickingSlotIndex + 1}") },
            text = {
                LazyColumn(modifier = Modifier.height(340.dp)) {
                    items(uiState.nonHiddenApps, key = { it.uniqueKey }) { app ->
                        Text(
                            text = if (app.isWorkProfile) "\${uiState.displayName(app)} (Work)" else uiState.displayName(app),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onSelectStaticSlot(pickingSlotIndex, app.packageName)
                                    pickingSlotIndex = -1
                                }
                                .padding(vertical = 12.dp, horizontal = 8.dp)
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { pickingSlotIndex = -1 }) { Text("Cancel") }
            }
        )
    }

    val editingGroup = uiState.appGroups.firstOrNull { it.id == editingGroupId }
    if (editingGroup != null) {
        AlertDialog(
            onDismissRequest = { editingGroupId = null },
            title = { Text("\${editingGroup.name} Apps") },
            text = {
                LazyColumn(modifier = Modifier.height(340.dp)) {
                    items(uiState.nonHiddenApps, key = { it.uniqueKey }) { app ->
                        val checked = editingGroup.packages.contains(app.packageName)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onToggleAppInGroup(editingGroup.id, app.packageName) }
                                .padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Checkbox(
                                checked = checked,
                                onCheckedChange = { onToggleAppInGroup(editingGroup.id, app.packageName) }
                            )
                            Text(
                                text = if (app.isWorkProfile) "\${uiState.displayName(app)} (Work)" else uiState.displayName(app),
                                modifier = Modifier.padding(start = 8.dp)
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { editingGroupId = null }) { Text("Done") }
            }
        )
    }

    val targetRenameGroup = renamingGroup
    if (targetRenameGroup != null) {
        AlertDialog(
            onDismissRequest = { renamingGroup = null },
            title = { Text("Rename Folder") },
            text = {
                OutlinedTextField(
                    value = renameGroupInput,
                    onValueChange = { renameGroupInput = it.take(30) },
                    label = { Text("Folder name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    if (renameGroupInput.isNotBlank()) onRenameGroup(targetRenameGroup.id, renameGroupInput)
                    renamingGroup = null
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renamingGroup = null }) { Text("Cancel") }
            }
        )
    }

    val targetRenameApp = renamingApp
    if (targetRenameApp != null) {
        AlertDialog(
            onDismissRequest = { renamingApp = null },
            title = { Text("Rename Display Name") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Original name: \${targetRenameApp.label}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = aliasInput,
                        onValueChange = { aliasInput = it.take(32) },
                        label = { Text("Custom label (leave blank for original)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    onSetAppAlias(targetRenameApp.packageName, aliasInput)
                    renamingApp = null
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renamingApp = null }) { Text("Cancel") }
            }
        )
    }

    val dialogMode = hiddenDialogMode
    if (dialogMode != null) {
        val appToUnhide = targetUnhideApp
        AlertDialog(
            onDismissRequest = { closePasswordDialog() },
            title = {
                Text(
                    when (dialogMode) {
                        "set" -> "Set Hidden Apps Password"
                        "change" -> "Change Password"
                        "remove_password" -> "Remove Password"
                        "unhide_password" -> "Remove from Hidden Apps"
                        else -> "Confirm Removal"
                    }
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    when (dialogMode) {
                        "set" -> {
                            Text(
                                text = "Apps can still be hidden at any time. Removing an app from Hidden Apps will ask for this password.",
                                fontSize = 13.sp
                            )
                            OutlinedTextField(
                                value = newPwdInput,
                                onValueChange = { newPwdInput = it.take(128); passwordError = "" },
                                label = { Text("Password (4–128 chars)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = confirmPwdInput,
                                onValueChange = { confirmPwdInput = it; passwordError = "" },
                                label = { Text("Confirm password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "change" -> {
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = { currentPwdInput = it; passwordError = "" },
                                label = { Text("Current password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = newPwdInput,
                                onValueChange = { newPwdInput = it.take(128); passwordError = "" },
                                label = { Text("New password (4–128 chars)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = confirmPwdInput,
                                onValueChange = { confirmPwdInput = it; passwordError = "" },
                                label = { Text("Confirm new password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "remove_password" -> {
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = { currentPwdInput = it; passwordError = "" },
                                label = { Text("Current password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        "unhide_password" -> {
                            Text(
                                text = "Enter password to remove \${appToUnhide?.let { uiState.displayName(it) } ?: "this app"} from Hidden Apps.",
                                fontSize = 13.sp
                            )
                            OutlinedTextField(
                                value = currentPwdInput,
                                onValueChange = { currentPwdInput = it; passwordError = "" },
                                label = { Text("Password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        else -> {
                            Text(
                                text = "Remove \${appToUnhide?.let { uiState.displayName(it) } ?: "this app"} from Hidden Apps?",
                                fontSize = 13.sp
                            )
                        }
                    }
                    if (passwordError.isNotBlank()) {
                        Text(text = passwordError, color = Color(0xFFDC2626), fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (dialogMode) {
                            "set" -> {
                                val trimmed = newPwdInput.trim()
                                when {
                                    trimmed.length < 4 -> passwordError = "Minimum 4 characters"
                                    newPwdInput != confirmPwdInput -> passwordError = "Passwords do not match"
                                    else -> {
                                        onSetHiddenPassword(trimmed)
                                        closePasswordDialog()
                                    }
                                }
                            }
                            "change" -> {
                                val trimmed = newPwdInput.trim()
                                when {
                                    trimmed.length < 4 -> passwordError = "Minimum 4 characters"
                                    newPwdInput != confirmPwdInput -> passwordError = "New passwords do not match"
                                    else -> {
                                        onVerifyHiddenPassword(currentPwdInput) { ok ->
                                            if (ok) {
                                                onSetHiddenPassword(trimmed)
                                                closePasswordDialog()
                                            } else {
                                                passwordError = "Incorrect current password"
                                            }
                                        }
                                    }
                                }
                            }
                            "remove_password" -> {
                                onVerifyHiddenPassword(currentPwdInput) { ok ->
                                    if (ok) {
                                        onClearHiddenPassword()
                                        closePasswordDialog()
                                    } else {
                                        passwordError = "Incorrect password"
                                    }
                                }
                            }
                            "unhide_password" -> {
                                onVerifyHiddenPassword(currentPwdInput) { ok ->
                                    if (ok) {
                                        currentPwdInput = ""
                                        passwordError = ""
                                        hiddenDialogMode = "unhide_confirm"
                                    } else {
                                        passwordError = "Incorrect password"
                                    }
                                }
                            }
                            else -> {
                                appToUnhide?.let { onToggleHidden(it.packageName) }
                                closePasswordDialog()
                            }
                        }
                    }
                ) {
                    Text(
                        when (dialogMode) {
                            "set" -> "Save Password"
                            "change" -> "Update Password"
                            "remove_password" -> "Confirm Remove"
                            "unhide_password" -> "Next"
                            else -> "Confirm Remove"
                        }
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { closePasswordDialog() }) { Text("Cancel") }
            }
        )
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ui/theme/Theme.kt`,
      language: 'kotlin',
      description: 'Material 3 dynamic color theme wrapper',
      content: `package ${pkg}.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext

@Composable
fun RailLauncherTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    val colorScheme = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> darkColorScheme()
        else -> lightColorScheme()
    }

    MaterialTheme(
        colorScheme = colorScheme,
        content = content
    )
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      language: 'kotlin',
      description: 'Launcher Activity entry point managing AppWidgetHost lifecycle, edge-to-edge rendering, and live usage refresh',
      content: `package ${pkg}

import android.app.Activity
import android.app.WallpaperManager
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.lifecycle.lifecycleScope
import ${pkg}.ui.LauncherRoot
import ${pkg}.ui.LauncherViewModel
import ${pkg}.ui.theme.RailLauncherTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {

    private val viewModel: LauncherViewModel by viewModels()
    private lateinit var appWidgetHost: AppWidgetHost
    private lateinit var appWidgetManager: AppWidgetManager

    companion object {
        private const val APPWIDGET_HOST_ID = 1024
    }

    private val pickLockWallpaperLauncher = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@registerForActivityResult
        lifecycleScope.launch(Dispatchers.IO) {
            val ok = runCatching {
                contentResolver.openInputStream(uri)?.use { stream ->
                    WallpaperManager.getInstance(this@MainActivity)
                        .setStream(stream, null, true, WallpaperManager.FLAG_LOCK)
                } ?: throw IllegalStateException("Unable to read selected image")
            }.isSuccess
            withContext(Dispatchers.Main) {
                Toast.makeText(
                    this@MainActivity,
                    if (ok) "Lock screen photo updated" else "Could not update lock screen photo",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private val configureWidgetLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val widgetId = result.data?.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (result.resultCode == Activity.RESULT_OK && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            val defaultHeightDp = (info?.minHeight?.takeIf { it > 0 } ?: 200).coerceIn(100, 420)
            viewModel.addWidgetId(widgetId, defaultHeightDp)
        } else if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            appWidgetHost.deleteAppWidgetId(widgetId)
        }
    }

    private val bindWidgetLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val widgetId = result.data?.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (result.resultCode == Activity.RESULT_OK && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            val info = appWidgetManager.getAppWidgetInfo(widgetId)
            launchConfigureOrAddWidget(widgetId, info)
        } else if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            appWidgetHost.deleteAppWidgetId(widgetId)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        appWidgetManager = AppWidgetManager.getInstance(this)
        appWidgetHost = AppWidgetHost(this, APPWIDGET_HOST_ID)

        setContent {
            RailLauncherTheme {
                LauncherRoot(
                    viewModel = viewModel,
                    appWidgetHost = appWidgetHost,
                    onRequestAddAppWidget = { provider -> bindSelectedAppWidget(provider) },
                    onRequestDeleteAppWidget = { widgetId -> appWidgetHost.deleteAppWidgetId(widgetId) },
                    onRequestPickLockScreenImage = {
                        pickLockWallpaperLauncher.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                        )
                    }
                )
            }
        }
    }

    override fun onStart() {
        super.onStart()
        appWidgetHost.startListening()
    }

    override fun onStop() {
        super.onStop()
        appWidgetHost.stopListening()
    }

    override fun onResume() {
        super.onResume()
        // Package changes are tracked live via LauncherApps.Callback; avoid reloading all icon bitmaps on every return to Home
        viewModel.refreshUsageOverview()
    }

    private fun bindSelectedAppWidget(provider: AppWidgetProviderInfo) {
        val widgetId = appWidgetHost.allocateAppWidgetId()
        val bound = appWidgetManager.bindAppWidgetIdIfAllowed(widgetId, provider.provider)
        if (bound) {
            launchConfigureOrAddWidget(widgetId, provider)
        } else {
            val bindIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_BIND).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, provider.provider)
            }
            bindWidgetLauncher.launch(bindIntent)
        }
    }

    private fun launchConfigureOrAddWidget(widgetId: Int, info: AppWidgetProviderInfo?) {
        val defaultHeightDp = (info?.minHeight?.takeIf { it > 0 } ?: 200).coerceIn(100, 420)
        if (info?.configure != null) {
            val configIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE).apply {
                component = info.configure
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            }
            val started = runCatching {
                configureWidgetLauncher.launch(configIntent)
            }.isSuccess
            if (!started) {
                viewModel.addWidgetId(widgetId, defaultHeightDp)
            }
        } else {
            viewModel.addWidgetId(widgetId, defaultHeightDp)
        }
    }
}
`,
    },
  ];

  return files;
}

export async function downloadAndroidProjectZip(
  config: LauncherConfig,
  apps: AndroidApp[],
): Promise<void> {
  const files = generateAndroidProjectFiles(config, apps);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({type: 'blob'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = sanitizeLauncherName(config.launcherName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.download = `${slug || 'raillauncher'}-android-project.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

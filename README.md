# RailLauncher Studio

> **⚡ 100% Vibe-Coded Project Notice**  
> Everything in this repository—both the web workbench/phone simulator and the generated Kotlin/Jetpack Compose Android launcher—was **100% vibe coded** through conversational AI iteration. It was built rapidly for real-world personal digital wellbeing and experimentation, not as polished enterprise software. Read through the code, fork it, tweak it, and use it at your own discretion.

**RailLauncher Studio** is an offline-first minimalist Android launcher workbench, interactive phone simulator, and **Android Studio (Kotlin + Jetpack Compose)** project generator designed to help people spend **less time on their phones**.

---

## Android Compatibility

- **Minimum Android Version:** **Android 8.0 (Oreo / API 26)** and newer (works on Android 8, 9, 10, 11, 12, 13, 14, 15, and 16).
- **Target & Compile SDK:** **Android 15 (API 35)** (adaptive + Material You monochrome icons, Android 11+ `<queries>` app visibility, Android 13+ Work Profile badges, and Android 15-ready edge-to-edge/role handling).
- **APK Output:** Builds both `app-debug.apk` (ready to sideload directly) and `app-release.apk` (optionally signed via GitHub Secrets).

---

## Screenshots

| Icon Grid View (6×4 + Folders) | Names-Only + Greyscale Mode | Mindful Open Delay |
| :---: | :---: | :---: |
| ![Icon Grid Home Screen](docs/screenshots/icon-grid-home.jpg) | ![Names-Only Greyscale Mode](docs/screenshots/names-only-greyscale.jpg) | ![Mindful Open Delay](docs/screenshots/mindful-open-delay.jpg) |

---

## Core Features

### Minimalist Home & Navigation
- **Two Screens Only:** Opens directly to your **Home Screen**. Swiping **left-to-right** reveals the **Widget Screen**, which hosts widgets exclusively from your own installed Android apps (`AppWidgetHost`).
- **Three Distraction-Free Home Views:**
  - **Icons (6×4):** 6 static apps pinned down the left rail + 3 scrollable columns on the right with optional **App Groups / Folders** (no search bar).
  - **Names Only:** Clean text-only list with unified hairline rows and your 6 static app names pinned seamlessly at the bottom (no icons, no search bar, no alphabetical sidebar).
  - **Type to Open:** Complete blank minimalism—hides all apps (including your Static 6) until you start typing the app name you deliberately came to open.
- **Digital Wellbeing Visuals:**
  - **Zero notification badges / unread dots**
  - **Greyscale (Monochrome) Mode** across the launcher
  - **Solid pastel colors only** on the Home Screen (no preset wallpapers or distracting art); optionally pick your own photo for the **Lock Screen** only, or keep it matching your calm pastel color.
- **Long-Press App Actions:** Rename aliases, inspect **App Info**, **Uninstall**, **Hide App**, or pin/move between Static 6 and the grid.

### Digital Wellbeing & Habit-Breaking Tools
- **Screen Time & Usage Stats (`UsageStatsManager`):** Tracks daily foreground time, app open counts, phone unlocks, and canceled impulse pauses—sortable by **Most Time Spent** or **Most Opened** inside Settings → Habits, with a calm optional summary line on Home.
- **Mindful Open Delay:** Configurable breath countdown (`0–10s`, default `2s`) with a **Cancel** button before launching apps.
- **Intention Prompts & Session Budgets:** Flag high-friction apps to ask *"Why are you opening this?"* before opening, with optional `1m / 5m / 10m` session budgets.
- **Re-Open Cooldowns:** Temporarily blocks impulsive back-to-back re-opens after closing a flagged app.
- **Wind-Down & Work Focus Schedules:** Automatically switch to Greyscale / Type-to-Open during evening Wind-Down hours, and hide distracting apps during Work Focus hours.
- **Settings Impulse Shield & Password Lock:** Adds an optional `0–60s` wait countdown before weakening limits, plus salted SHA-256 password protection for Settings and unhiding Hidden Apps.
- **Calm Notification Digest (`NotificationListenerService`):** Holds non-urgent notifications locally off the lock screen into a quiet digest card on the Widget Screen while letting urgent apps through.

### Privacy & Security
- **100% Offline Android Launcher:** Requests **zero** `INTERNET` permissions (`android:allowBackup="false"`), zero analytics, and connects to zero external servers.
- **Local-Only Web Workbench:** Simulator preferences, usage previews, and custom JSON backups stay strictly in your browser (`localStorage`), with salted SHA-256 lock secrets excluded from backup exports.

---

## Build the Android APK

### Option 1: Build Automatically From This GitHub Repo (No Second Repo Needed)
1. Push this repository to GitHub (the root `.github/workflows/build-apk.yml` workflow is already included).
2. Open your repo's **Actions** tab and click the **Build Android APKs** run (or click **Run workflow**).
3. Download `app-debug.apk` directly from the **Releases** tab (**`latest`** release), or from the **Build Android APKs** run's **Artifacts** (`app-debug-apk`). You can customize launcher layout, Static apps, colors, and limits directly inside the phone app, or import a JSON backup.
4. *(Optional)* Add `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` in repository secrets for signed release builds.

### Option 2: Export Standalone ZIP (Pre-Baked Browser Settings / Android Studio)
1. Open the web studio, customize your settings, click **Export Android ZIP**, and unzip the downloaded folder.
2. Open the unzipped folder in **Android Studio** (**Open** → select `settings.gradle.kts` folder → Gradle Sync → **Build → Build APK(s)** or **Run ▶** via USB Debugging).

---

## Run the Web Workbench Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser to customize the launcher, test habits in the live phone simulator, inspect the generated Kotlin files, or export the Android Studio ZIP.

---

## Vibe-Coded Disclaimer

Built quickly through conversational prompting to prototype a calmer, anti-doomscroll Android phone setup. Expect pragmatic code optimized for clarity and iteration—contributions, forks, and remixes are welcome!

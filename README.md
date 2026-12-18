# RailLauncher Studio

> **⚡ Vibe-Coded Project Notice**  
> This entire project—both the interactive web workbench and the exported Kotlin/Jetpack Compose Android launcher—was **100% vibe coded** through iterative natural-language prompting. Expect pragmatic, direct code tailored around personal simplicity and digital wellbeing rather than over-engineered enterprise architecture.

**RailLauncher Studio** is a minimalist Android launcher workbench, live interactive phone simulator, and exportable **Android Studio (Kotlin + Jetpack Compose)** project generator designed to help people spend **less time on their phones**.

---

## Screenshots

| Icon Grid View (6×4 + Folders) | Names-Only + Greyscale Mode | 2-Second Mindful Open Delay |
| :---: | :---: | :---: |
| ![Icon Grid Home Screen](docs/screenshots/icon-grid-home.jpg) | ![Names-Only Greyscale Mode](docs/screenshots/names-only-greyscale.jpg) | ![2-Second Mindful Open Delay](docs/screenshots/mindful-open-delay.jpg) |

---

## Core Features

- **Two Screens Only**: Opens directly to the **Home Screen**. Swiping **left-to-right** reveals the **Widget Screen**, which hosts widgets exclusively from your own installed Android apps (`AppWidgetHost`).
- **Two Clean Home Modes**:
  - **Icon Grid (6×4)**: 6 static apps pinned down the left rail + 3 scrollable columns on the right with optional **App Groups / Folders**.
  - **Names Only (No Icons)**: Ungrouped **A–Z** app names scrolling above + your 6 static app names pinned at the bottom.
- **2-Second Mindful Open Delay (On by Default)**: Every app tap pauses for 2 seconds with a calm *"Take a breath"* countdown and **Cancel** button to curb impulse opens (toggleable in Settings).
- **Digital Wellbeing Aesthetics**:
  - **Zero notification badges / unread dots**
  - **Greyscale (Monochrome) Mode** toggle across the launcher
  - **Solid pastel colors only** on the Home Screen (no distracting wallpapers); choose a photo from **Photos** for the **Lock Screen** only
- **Hidden Apps (Add Anytime · Password + Confirm to Remove)**:
  - Hide any app with one tap whenever you want—no password needed to hide.
  - Optionally set a **4–128 character password** (salted SHA-256) so removing an app from Hidden Apps requires both your password and a confirmation step.
- **Long-Press App Actions**: Press and hold any app for **App Info**, **Uninstall**, or **Hide App**.
- **Offline & Private**: Generated Android launcher requests zero internet, contacts, or location permissions.

---

## Run the Web Workbench Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser to customize the launcher, test it in the live phone simulator, or export the Android Studio project.

---

## Export & Build the Android APK

1. Click **Export Android ZIP** in the top-right corner of RailLauncher Studio and unzip the folder.
2. **In Android Studio**: Click **Open**, choose the unzipped folder (with `settings.gradle.kts` and `app/`), wait for Gradle Sync, and click **Build → Build App Bundle(s) / APK(s) → Build APK(s)** (or **Run ▶** via USB debugging).
3. **Without Android Studio**: Push the unzipped Android folder to a GitHub repository and run the included `.github/workflows/build-apk.yml` GitHub Action to download `app-debug.apk`.

---

## Vibe-Coded Disclaimer

Built fast through conversational iteration to test minimalist launcher ideas in real life. Feel free to fork, tweak, and remix!

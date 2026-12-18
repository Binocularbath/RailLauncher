import React, {useState} from 'react';
import {CheckCircle2, Download, Laptop, Smartphone} from 'lucide-react';
import {AndroidApp, LauncherConfig} from '../types/launcher';
import {downloadAndroidProjectZip} from '../utils/androidProjectGenerator';

interface BuildGuidePanelProps {
  config: LauncherConfig;
  apps: AndroidApp[];
}

export const BuildGuidePanel: React.FC<BuildGuidePanelProps> = ({config, apps}) => {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAndroidProjectZip(config, apps);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">
          How to Get an Installable APK Without Installing Android Studio
        </h2>
        <p className="text-sm text-slate-600 mt-1 leading-relaxed max-w-2xl">
          Every Kotlin file, Compose layout, manifest entry, and Gradle configuration for{' '}
          <span className="font-medium text-slate-900">{config.launcherName || 'RailLauncher'}</span>{' '}
          is already written. You can test the layout here now and compile a real Android APK in the cloud using GitHub Actions.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="text-xs font-mono text-slate-500 mb-1">01. Export</div>
            <div className="text-sm font-semibold text-slate-900">Download Project ZIP</div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Includes the full Kotlin source, Manifest, DataStore preferences, and a pre-wired GitHub Actions workflow.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="text-xs font-mono text-slate-500 mb-1">02. Cloud Compile</div>
            <div className="text-sm font-semibold text-slate-900">Push to GitHub Actions</div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Upload the unzipped folder to a GitHub repo. GitHub runs Gradle 8.9 on Ubuntu and builds both{' '}
              <span className="font-mono">app-debug.apk</span> and{' '}
              <span className="font-mono">app-release</span> artifacts (optionally signed via secrets).
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="text-xs font-mono text-slate-500 mb-1">03. Install</div>
            <div className="text-sm font-semibold text-slate-900">Sideload on Android</div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Download the <span className="font-mono">app-debug-apk</span> artifact on your phone, open it to install, and set it as your Default Home App.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Preparing ZIP...' : 'Download Ready-to-Build Android Project (.zip)'}
          </button>
        </div>
      </section>

      <section className="pt-6 border-t border-slate-200">
        <h3 className="text-base font-semibold text-slate-900 mb-3">
          What Is Already Implemented in the Kotlin Source
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              title: '3 Home Views: Icons, Names Only & Type to Open',
              detail: 'HomeScreen.kt switches between the 6×4 icon rail, unified hairline Names-Only list, and distraction-free Type-to-Open mode.',
            },
            {
              title: 'Screen Time & App Habit Analytics',
              detail: 'UsageStatsRepository.kt tracks daily foreground time, most-opened apps, phone unlocks, pauses saved, and stated launch intentions.',
            },
            {
              title: 'Intention Prompts, Cooldowns & Impulse Shield',
              detail: 'Prompts "Why?" + session budget timers on flagged apps, enforces re-open cooldowns, and adds a wait timer before weakening limits.',
            },
            {
              title: 'Wind-Down, Work Focus & Calm Digest',
              detail: 'Schedules automatic greyscale/Type-to-Open Wind-Down, Work app hiding, and CalmNotificationListenerService batching on Widgets.',
            },
            {
              title: 'LauncherApps + Work Profile & Widgets',
              detail: 'AppRepository.kt queries personal and Work profiles live, while WidgetScreen.kt hosts resizable AppWidgetHost widgets.',
            },
            {
              title: 'Adaptive Icons, JSON Backup v2 & Release Build',
              detail: 'Includes adaptive/monochrome ic_launcher vectors, on-device JSON backup/restore, and signed-ready GitHub Actions APK builds.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-white"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Laptop className="w-4 h-4 text-slate-600" />
            <span>When You Install Android Studio Later</span>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>Unzip the downloaded folder anywhere on your computer.</li>
            <li>Launch Android Studio and pick <strong>Open</strong> (not New Project).</li>
            <li>Select the unzipped folder and let Gradle sync dependencies.</li>
            <li>Plug in your Android phone with USB Debugging on and click <strong>Run</strong>.</li>
          </ol>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Smartphone className="w-4 h-4 text-slate-600" />
            <span>Setting It as Your Default Launcher</span>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>Open your newly installed app from the app drawer.</li>
            <li>Tap the gear icon (or long-press empty space) to open Launcher Settings.</li>
            <li>Tap <strong>Set as Default Phone Launcher</strong> at the top of Settings.</li>
            <li>Select <strong>{config.launcherName || 'RailLauncher'}</strong> as your Home app.</li>
          </ol>
        </div>
      </section>
    </div>
  );
};

import {useEffect, useState} from 'react';
import {Download} from 'lucide-react';
import {BuildGuidePanel} from './components/BuildGuidePanel';
import {CodeExplorerPanel} from './components/CodeExplorerPanel';
import {ConfigPanel} from './components/ConfigPanel';
import {PhoneSimulator} from './components/PhoneSimulator';
import {
  createDefaultUsageStats,
  DEFAULT_APPS,
  DEFAULT_LAUNCHER_CONFIG,
} from './data/defaultApps';
import {
  LauncherConfig,
  SchedulePreviewMode,
  UsageStatsState,
} from './types/launcher';
import {downloadAndroidProjectZip} from './utils/androidProjectGenerator';
import {sanitizeLauncherConfig} from './utils/configBackup';
import {loadUsageStats, USAGE_STORAGE_KEY} from './utils/usageStats';

const STORAGE_KEY = 'raillauncher_config_v2';

type WorkspaceTab = 'configure' | 'code' | 'guide';

function loadInitialConfig(): LauncherConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LAUNCHER_CONFIG;
    return sanitizeLauncherConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_LAUNCHER_CONFIG;
  }
}

export default function App() {
  const [config, setConfig] = useState<LauncherConfig>(loadInitialConfig);
  const [usageStats, setUsageStats] = useState<UsageStatsState>(loadUsageStats);
  const [schedulePreview, setSchedulePreview] = useState<SchedulePreviewMode>('auto');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('configure');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usageStats));
    } catch {
      // Ignore storage quota errors
    }
  }, [usageStats]);

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      await downloadAndroidProjectZip(config, DEFAULT_APPS);
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_LAUNCHER_CONFIG);
  };

  const handleResetUsageStats = () => {
    setUsageStats(createDefaultUsageStats());
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('configure');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RailLauncher
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('configure')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'configure'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Launcher & Habits
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'code'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Android Studio Code
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'text-slate-900 underline underline-offset-8 decoration-blue-600 decoration-2'
                  : ''
              }`}
            >
              Build Guide
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportZip}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting ? 'Exporting...' : 'Export Android ZIP'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workspace */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Mindful Single-Screen Android Launcher
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5 leading-relaxed">
            Switch between Icons (6×4), Names Only, and Type-to-Open modes, inspect daily screen time & launch habits, enforce cooldowns and focus schedules, and export the complete Android APK project.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-start gap-8">
          {/* Left Stage: Interactive Android Handset Simulator */}
          <div className="w-full lg:w-[380px] shrink-0 lg:sticky lg:top-24 flex justify-center">
            <PhoneSimulator
              config={config}
              apps={DEFAULT_APPS}
              usageStats={usageStats}
              schedulePreview={schedulePreview}
              onChangeSchedulePreview={setSchedulePreview}
              onChangeUsageStats={setUsageStats}
              onChangeConfig={setConfig}
            />
          </div>

          {/* Right Stage: Configurator, Generated Kotlin Code, and Cloud Build Guide */}
          <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit mb-6 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab('configure')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'configure'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Launcher & Habits
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('code')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'code'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Android Studio Code
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('guide')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'guide'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Build Without Android Studio
              </button>
            </div>

            {activeTab === 'configure' && (
              <ConfigPanel
                config={config}
                apps={DEFAULT_APPS}
                usageStats={usageStats}
                schedulePreview={schedulePreview}
                onChangeSchedulePreview={setSchedulePreview}
                onResetUsageStats={handleResetUsageStats}
                onChangeConfig={setConfig}
                onResetDefaults={handleResetDefaults}
              />
            )}

            {activeTab === 'code' && (
              <CodeExplorerPanel config={config} apps={DEFAULT_APPS} />
            )}

            {activeTab === 'guide' && (
              <BuildGuidePanel config={config} apps={DEFAULT_APPS} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

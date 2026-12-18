import React, {useMemo, useState} from 'react';
import {
  BarChart3,
  Clock,
  Eye,
  EyeOff,
  Flame,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {AndroidApp, LauncherConfig, UsageStatsState} from '../types/launcher';
import {formatDurationCompact, getSortedUsageRows} from '../utils/usageStats';
import {AppIconGlyph} from './AppIconGlyph';

interface UsageStatsCardProps {
  config: LauncherConfig;
  apps: AndroidApp[];
  usageStats: UsageStatsState;
  onToggleFrictionApp: (appId: string) => void;
  onToggleHiddenApp: (app: AndroidApp) => void;
  onResetUsageStats: () => void;
}

export const UsageStatsCard: React.FC<UsageStatsCardProps> = ({
  config,
  apps,
  usageStats,
  onToggleFrictionApp,
  onToggleHiddenApp,
  onResetUsageStats,
}) => {
  const [sortBy, setSortBy] = useState<'time' | 'opens'>('time');

  const rows = useMemo(
    () => getSortedUsageRows(apps, usageStats, config, sortBy),
    [apps, usageStats, config, sortBy],
  );

  const totals = useMemo(() => {
    let totalSeconds = 0;
    let totalOpens = 0;
    let topAppName = 'None';
    let topSeconds = 0;
    for (const r of rows) {
      totalSeconds += r.secondsToday;
      totalOpens += r.opensToday;
      if (r.secondsToday > topSeconds) {
        topSeconds = r.secondsToday;
        topAppName = r.displayName;
      }
    }
    const avgMinutesPerPickup =
      totalOpens > 0 ? Math.round(totalSeconds / 60 / totalOpens) : 0;
    return {
      totalSeconds,
      totalOpens,
      topAppName,
      topSharePct: totalSeconds > 0 ? Math.round((topSeconds / totalSeconds) * 100) : 0,
      avgMinutesPerPickup,
    };
  }, [rows]);

  const maxMetric = useMemo(() => {
    if (rows.length === 0) return 1;
    return Math.max(
      1,
      ...rows.map((r) => (sortBy === 'opens' ? r.opensToday : r.secondsToday)),
    );
  }, [rows, sortBy]);

  return (
    <section className="pt-6 border-t border-slate-200">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-slate-700" />
            <span>Screen Time & App Habits (Today)</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live stats update as you unlock and use apps in the simulator. On Android, powered locally by UsageStatsManager.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetUsageStats}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Today
        </button>
      </div>

      {/* 4 Neutral Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Total Time Today</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatDurationCompact(totals.totalSeconds)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
            {totals.totalSeconds > 0
              ? `${totals.topAppName} (${totals.topSharePct}%)`
              : 'No screen time logged'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-slate-500" />
            <span>App Launches</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {totals.totalOpens}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            ~{totals.avgMinutesPerPickup}m avg per open
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-slate-500" />
            <span>Phone Unlocks</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {usageStats.unlocksToday}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Shown calmly on Home
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />
            <span>Pauses Saved</span>
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {usageStats.mindfulCancelsToday}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Canceled during delay
          </div>
        </div>
      </div>

      {/* Sort Switcher + Per-App Usage List */}
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
          <span className="text-xs font-semibold text-slate-800">
            App Breakdown ({rows.length} active today)
          </span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setSortBy('time')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                sortBy === 'time'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Most Time Spent
            </button>
            <button
              type="button"
              onClick={() => setSortBy('opens')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                sortBy === 'opens'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Most Opened
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-500">
            No app sessions recorded yet today. Open an app on the simulated phone to track time spent and launch frequency.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 max-h-[320px] overflow-y-auto studio-scroll">
            {rows.map((row, idx) => {
              const value = sortBy === 'opens' ? row.opensToday : row.secondsToday;
              const pct = Math.max(4, Math.round((value / maxMetric) * 100));
              const shareOfTime =
                totals.totalSeconds > 0
                  ? Math.round((row.secondsToday / totals.totalSeconds) * 100)
                  : 0;

              return (
                <div
                  key={row.app.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-[200px] flex-1">
                    <span className="text-xs font-mono text-slate-400 w-5 shrink-0 tabular-nums">
                      #{idx + 1}
                    </span>
                    <AppIconGlyph
                      iconKey={row.app.iconKey}
                      accentColor={row.app.accentColor}
                      surfaceColor={row.app.surfaceColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {row.displayName}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 tabular-nums shrink-0">
                          {formatDurationCompact(row.secondsToday)} · {row.opensToday}×
                        </span>
                      </div>

                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                        <div
                          className={`h-full rounded-full transition-all ${
                            row.isFriction ? 'bg-amber-500' : 'bg-slate-700'
                          }`}
                          style={{width: `${pct}%`}}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1 tabular-nums">
                        <span>
                          {shareOfTime}% of today · avg {formatDurationCompact(row.avgSecondsPerOpen)}/open
                        </span>
                        {row.isFriction && (
                          <span className="text-amber-700 font-medium">
                            Friction active
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFrictionApp(row.app.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        row.isFriction
                          ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {row.isFriction ? 'Friction On' : '+ Add Friction'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleHiddenApp(row.app)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        row.isHidden
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {row.isHidden ? (
                        <>
                          <EyeOff className="w-3 h-3" />
                          Hidden
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" />
                          Hide
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {usageStats.intentionLogs.length > 0 && (
        <div className="mt-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div className="text-xs font-semibold text-slate-800 mb-2">
            Recent Stated Intentions
          </div>
          <div className="space-y-1.5">
            {usageStats.intentionLogs.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 text-xs text-slate-600 bg-white border border-slate-200/80 rounded-lg px-3 py-1.5"
              >
                <div className="truncate">
                  <span className="font-medium text-slate-900">{entry.appName}:</span>{' '}
                  <span>{entry.reason}</span>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                  {entry.budgetMinutes ? `${entry.budgetMinutes}m limit` : 'No timer'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

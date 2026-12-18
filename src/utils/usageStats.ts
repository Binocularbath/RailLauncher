import {createDefaultUsageStats, getTodayDateKey} from '../data/defaultApps';
import {
  AndroidApp,
  LauncherConfig,
  LauncherLayoutMode,
  SchedulePreviewMode,
  UsageStatsState,
} from '../types/launcher';

export const USAGE_STORAGE_KEY = 'raillauncher_usage_stats_v1';

export function loadUsageStats(): UsageStatsState {
  const today = getTodayDateKey();
  try {
    const raw = window.localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return createDefaultUsageStats();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.dateKey !== today) {
      return createDefaultUsageStats();
    }

    const safeByApp: UsageStatsState['byApp'] = {};
    if (parsed.byApp && typeof parsed.byApp === 'object' && !Array.isArray(parsed.byApp)) {
      for (const [appId, rec] of Object.entries(parsed.byApp as Record<string, unknown>)) {
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(appId)) continue;
        const r = rec as Record<string, unknown>;
        safeByApp[appId] = {
          opensToday: typeof r.opensToday === 'number' && Number.isFinite(r.opensToday) ? Math.max(0, Math.round(r.opensToday)) : 0,
          secondsToday: typeof r.secondsToday === 'number' && Number.isFinite(r.secondsToday) ? Math.max(0, Math.round(r.secondsToday)) : 0,
          lastClosedAt: typeof r.lastClosedAt === 'number' && Number.isFinite(r.lastClosedAt) ? Math.max(0, Math.round(r.lastClosedAt)) : 0,
        };
      }
    }

    const safeIntentions: UsageStatsState['intentionLogs'] = [];
    if (Array.isArray(parsed.intentionLogs)) {
      for (const item of parsed.intentionLogs.slice(0, 25)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const entry = item as Record<string, unknown>;
        if (typeof entry.appId !== 'string' || typeof entry.reason !== 'string') continue;
        const cleanReason = entry.reason.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 60);
        const cleanAppName =
          typeof entry.appName === 'string'
            ? entry.appName.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 40)
            : entry.appId.slice(0, 40);
        if (!cleanReason) continue;
        safeIntentions.push({
          id: typeof entry.id === 'string' ? entry.id.slice(0, 40) : `log_${safeIntentions.length}`,
          appId: entry.appId.slice(0, 40),
          appName: cleanAppName || 'App',
          reason: cleanReason,
          budgetMinutes:
            typeof entry.budgetMinutes === 'number' && Number.isFinite(entry.budgetMinutes)
              ? Math.max(1, Math.min(60, Math.round(entry.budgetMinutes)))
              : null,
          timestamp:
            typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp)
              ? Math.max(0, entry.timestamp)
              : 0,
        });
      }
    }

    return {
      dateKey: today,
      unlocksToday:
        typeof parsed.unlocksToday === 'number' && Number.isFinite(parsed.unlocksToday)
          ? Math.max(0, Math.round(parsed.unlocksToday))
          : 0,
      mindfulCancelsToday:
        typeof parsed.mindfulCancelsToday === 'number' && Number.isFinite(parsed.mindfulCancelsToday)
          ? Math.max(0, Math.round(parsed.mindfulCancelsToday))
          : 0,
      byApp: safeByApp,
      intentionLogs: safeIntentions,
    };
  } catch {
    return createDefaultUsageStats();
  }
}

export function formatDurationCompact(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return '0m';
  if (sec < 60) return `${sec}s`;
  const totalMinutes = Math.floor(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

export function formatHourLabel(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

export function isHourInRange(hour: number, startHour: number, endHour: number): boolean {
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return hour >= startHour && hour < endHour;
  }
  return hour >= startHour || hour < endHour;
}

export interface ActiveScheduleState {
  isWindDownActive: boolean;
  isWorkHoursActive: boolean;
  effectiveLayoutMode: LauncherLayoutMode;
  effectiveGrayscale: boolean;
  workHiddenSet: Set<string>;
}

export function resolveScheduleState(
  config: LauncherConfig,
  previewOverride: SchedulePreviewMode = 'auto',
  now: Date = new Date(),
): ActiveScheduleState {
  const hour = now.getHours();

  const isWindDownActive =
    previewOverride === 'wind_down'
      ? true
      : previewOverride === 'normal' || previewOverride === 'work'
        ? false
        : config.windDownEnabled &&
          isHourInRange(hour, config.windDownStartHour, config.windDownEndHour);

  const isWorkHoursActive =
    previewOverride === 'work'
      ? true
      : previewOverride === 'normal' || previewOverride === 'wind_down'
        ? false
        : config.workHoursEnabled &&
          isHourInRange(hour, config.workStartHour, config.workEndHour);

  let effectiveLayoutMode: LauncherLayoutMode = config.layoutMode;
  if (isWindDownActive && config.windDownLayoutMode !== 'keep') {
    effectiveLayoutMode = config.windDownLayoutMode;
  }

  const effectiveGrayscale =
    config.grayscaleMode || (isWindDownActive && config.windDownGrayscale);

  const workHiddenSet = new Set<string>(
    isWorkHoursActive ? config.workHiddenAppIds : [],
  );

  return {
    isWindDownActive,
    isWorkHoursActive,
    effectiveLayoutMode,
    effectiveGrayscale,
    workHiddenSet,
  };
}

export interface RankedAppUsageRow {
  app: AndroidApp;
  displayName: string;
  opensToday: number;
  secondsToday: number;
  avgSecondsPerOpen: number;
  lastClosedAt: number;
  isFriction: boolean;
  isHidden: boolean;
}

export function getSortedUsageRows(
  apps: AndroidApp[],
  usage: UsageStatsState,
  config: LauncherConfig,
  sortBy: 'time' | 'opens',
): RankedAppUsageRow[] {
  const hiddenSet = new Set(config.hiddenAppIds);
  const frictionSet = new Set(config.frictionAppIds);

  const rows: RankedAppUsageRow[] = [];
  for (const app of apps) {
    const rec = usage.byApp[app.id];
    if (!rec || (rec.opensToday <= 0 && rec.secondsToday <= 0)) continue;
    const opens = Math.max(0, rec.opensToday);
    const secs = Math.max(0, rec.secondsToday);
    rows.push({
      app,
      displayName: config.appAliases[app.id]?.trim() || app.name,
      opensToday: opens,
      secondsToday: secs,
      avgSecondsPerOpen: opens > 0 ? Math.round(secs / opens) : 0,
      lastClosedAt: rec.lastClosedAt || 0,
      isFriction: frictionSet.has(app.id),
      isHidden: hiddenSet.has(app.id),
    });
  }

  rows.sort((a, b) => {
    if (sortBy === 'opens') {
      return b.opensToday - a.opensToday || b.secondsToday - a.secondsToday;
    }
    return b.secondsToday - a.secondsToday || b.opensToday - a.opensToday;
  });

  return rows;
}

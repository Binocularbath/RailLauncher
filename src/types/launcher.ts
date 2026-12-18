export type WallpaperId =
  | 'pastel_sage'
  | 'pastel_sky'
  | 'pastel_lavender'
  | 'pastel_peach'
  | 'pastel_rose'
  | 'pastel_sand'
  | 'pastel_dusk';

export type LockScreenWallpaperId = 'match_home' | 'custom_photo';

export type LauncherLayoutMode = 'grid_icons' | 'text_only' | 'type_to_open';

export type MindfulDelaySeconds = 1 | 2 | 3 | 5;

export type CooldownMinutes = 0 | 5 | 10 | 15 | 30;

export type ImpulseShieldSeconds = 0 | 15 | 30 | 60;

export type WindDownLayoutTarget = 'keep' | 'text_only' | 'type_to_open';

export type SchedulePreviewMode = 'auto' | 'normal' | 'work' | 'wind_down';

export type WidgetSizePreset = 'compact' | 'medium' | 'tall';

export type WidgetId =
  | 'weather_forecast'
  | 'calendar_agenda'
  | 'spotify_player'
  | 'keep_note'
  | 'tasks_list'
  | 'clock_world'
  | 'fitness_rings';

export interface AppWidgetCatalogItem {
  id: WidgetId;
  appId: string;
  widgetName: string;
  sizeLabel: string;
  description: string;
  defaultSize: WidgetSizePreset;
}

export interface WidgetConfig {
  id: WidgetId;
  enabled: boolean;
  size?: WidgetSizePreset;
}

export interface AndroidApp {
  id: string;
  name: string;
  packageName: string;
  category: 'Communication' | 'Media' | 'Productivity' | 'Utilities' | 'System';
  iconKey: string;
  accentColor: string;
  surfaceColor: string;
}

export interface AppGroup {
  id: string;
  name: string;
  appIds: string[];
}

export interface AppUsageRecord {
  opensToday: number;
  secondsToday: number;
  lastClosedAt: number;
}

export interface IntentionLogEntry {
  id: string;
  appId: string;
  appName: string;
  reason: string;
  budgetMinutes: number | null;
  timestamp: number;
}

export interface UsageStatsState {
  dateKey: string;
  unlocksToday: number;
  mindfulCancelsToday: number;
  byApp: Record<string, AppUsageRecord>;
  intentionLogs: IntentionLogEntry[];
}

export interface LauncherConfig {
  launcherName: string;
  packageId: string;
  layoutMode: LauncherLayoutMode;
  staticAppIds: string[];
  hiddenAppIds: string[];
  appGroups: AppGroup[];
  appAliases: Record<string, string>;
  excludeStaticFromScrollGrid: boolean;
  showAppLabels: boolean;
  showQuickSearch: boolean;
  grayscaleMode: boolean;
  mindfulLaunchDelayEnabled: boolean;
  mindfulDelaySeconds: MindfulDelaySeconds;
  exemptStaticFromDelay: boolean;
  frictionAppIds: string[];
  requireIntentionPrompt: boolean;
  cooldownMinutes: CooldownMinutes;
  windDownEnabled: boolean;
  windDownStartHour: number;
  windDownEndHour: number;
  windDownGrayscale: boolean;
  windDownLayoutMode: WindDownLayoutTarget;
  workHoursEnabled: boolean;
  workStartHour: number;
  workEndHour: number;
  workHiddenAppIds: string[];
  showDailyStatsBanner: boolean;
  impulseShieldSeconds: ImpulseShieldSeconds;
  calmDigestEnabled: boolean;
  digestUrgentAppIds: string[];
  lockAllSettingsWithPassword: boolean;
  wallpaper: WallpaperId;
  lockScreenWallpaper: LockScreenWallpaperId;
  customLockScreenPhoto: string;
  widgets: WidgetConfig[];
  settingsLockSalt: string;
  settingsLockHash: string;
}

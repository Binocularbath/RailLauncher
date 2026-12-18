import {DEFAULT_APPS, DEFAULT_LAUNCHER_CONFIG, INSTALLED_APP_WIDGETS, WALLPAPERS} from '../data/defaultApps';
import {
  AppGroup,
  CooldownMinutes,
  ImpulseShieldSeconds,
  LauncherConfig,
  LauncherLayoutMode,
  LockScreenWallpaperId,
  MindfulDelaySeconds,
  WallpaperId,
  WidgetConfig,
  WidgetId,
  WidgetSizePreset,
  WindDownLayoutTarget,
} from '../types/launcher';
import {sanitizeLauncherName, sanitizePackageId} from './androidProjectGenerator';

const VALID_APP_IDS = new Set(DEFAULT_APPS.map((a) => a.id));
const VALID_WALLPAPERS = new Set<WallpaperId>(Object.keys(WALLPAPERS) as WallpaperId[]);
const VALID_LAYOUT_MODES = new Set<LauncherLayoutMode>([
  'grid_icons',
  'text_only',
  'type_to_open',
]);
const VALID_WIDGET_IDS = new Set<WidgetId>(INSTALLED_APP_WIDGETS.map((w) => w.id));
const VALID_WIDGET_SIZES = new Set<WidgetSizePreset>(['compact', 'medium', 'tall']);
const VALID_DELAY_SECONDS = new Set<MindfulDelaySeconds>([1, 2, 3, 5]);
const VALID_COOLDOWN_MINUTES = new Set<CooldownMinutes>([0, 5, 10, 15, 30]);
const VALID_IMPULSE_SHIELD_SECONDS = new Set<ImpulseShieldSeconds>([0, 15, 30, 60]);
const VALID_WIND_DOWN_LAYOUTS = new Set<WindDownLayoutTarget>([
  'keep',
  'text_only',
  'type_to_open',
]);

function clampHour(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const rounded = Math.round(val);
  return Math.max(0, Math.min(23, rounded));
}

function sanitizeAppIdArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  return Array.from(
    new Set(val.filter((id): id is string => typeof id === 'string' && VALID_APP_IDS.has(id))),
  );
}

export function sanitizeLauncherConfig(parsed: unknown): LauncherConfig {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return DEFAULT_LAUNCHER_CONFIG;
  }
  const obj = parsed as Record<string, unknown>;

  const hiddenAppIds = sanitizeAppIdArray(obj.hiddenAppIds, DEFAULT_LAUNCHER_CONFIG.hiddenAppIds);
  const hiddenSet = new Set(hiddenAppIds);

  const staticAppIds = Array.isArray(obj.staticAppIds)
    ? Array.from(
        new Set(
          obj.staticAppIds.filter(
            (id): id is string =>
              typeof id === 'string' && VALID_APP_IDS.has(id) && !hiddenSet.has(id),
          ),
        ),
      ).slice(0, 6)
    : DEFAULT_LAUNCHER_CONFIG.staticAppIds;

  let appGroups: AppGroup[] = DEFAULT_LAUNCHER_CONFIG.appGroups;
  if (Array.isArray(obj.appGroups)) {
    const seenGroupIds = new Set<string>();
    const parsedGroups: AppGroup[] = [];
    for (const item of obj.appGroups) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const g = item as Record<string, unknown>;
      const id = typeof g.id === 'string' ? g.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
      const name =
        typeof g.name === 'string'
          ? g.name.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 30)
          : '';
      if (!id || !name || seenGroupIds.has(id)) continue;
      seenGroupIds.add(id);
      const appIds = sanitizeAppIdArray(g.appIds, []);
      parsedGroups.push({id, name, appIds});
    }
    appGroups = parsedGroups;
  }

  const appAliases: Record<string, string> = {};
  if (obj.appAliases && typeof obj.appAliases === 'object' && !Array.isArray(obj.appAliases)) {
    for (const [appId, aliasVal] of Object.entries(obj.appAliases as Record<string, unknown>)) {
      if (!VALID_APP_IDS.has(appId) || typeof aliasVal !== 'string') continue;
      const cleanAlias = aliasVal.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 32);
      if (cleanAlias) {
        appAliases[appId] = cleanAlias;
      }
    }
  }

  const wallpaper =
    typeof obj.wallpaper === 'string' && VALID_WALLPAPERS.has(obj.wallpaper as WallpaperId)
      ? (obj.wallpaper as WallpaperId)
      : DEFAULT_LAUNCHER_CONFIG.wallpaper;

  const customLockScreenPhoto =
    typeof obj.customLockScreenPhoto === 'string' &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
      obj.customLockScreenPhoto,
    ) &&
    obj.customLockScreenPhoto.length <= 1_800_000
      ? obj.customLockScreenPhoto
      : '';

  const lockScreenWallpaper: LockScreenWallpaperId =
    obj.lockScreenWallpaper === 'custom_photo' && customLockScreenPhoto.length > 0
      ? 'custom_photo'
      : 'match_home';

  const layoutMode =
    typeof obj.layoutMode === 'string' &&
    VALID_LAYOUT_MODES.has(obj.layoutMode as LauncherLayoutMode)
      ? (obj.layoutMode as LauncherLayoutMode)
      : DEFAULT_LAUNCHER_CONFIG.layoutMode;

  const orderedWidgets: WidgetConfig[] = [];
  const seenWidgetIds = new Set<WidgetId>();
  if (Array.isArray(obj.widgets)) {
    for (const item of obj.widgets) {
      if (!item || typeof item !== 'object') continue;
      const w = item as {id?: unknown; enabled?: unknown; size?: unknown};
      if (
        typeof w.id === 'string' &&
        VALID_WIDGET_IDS.has(w.id as WidgetId) &&
        !seenWidgetIds.has(w.id as WidgetId)
      ) {
        const id = w.id as WidgetId;
        seenWidgetIds.add(id);
        const defaultItem = INSTALLED_APP_WIDGETS.find((c) => c.id === id);
        const size: WidgetSizePreset =
          typeof w.size === 'string' && VALID_WIDGET_SIZES.has(w.size as WidgetSizePreset)
            ? (w.size as WidgetSizePreset)
            : defaultItem?.defaultSize ?? 'medium';
        orderedWidgets.push({
          id,
          enabled: typeof w.enabled === 'boolean' ? w.enabled : false,
          size,
        });
      }
    }
  }
  for (const def of DEFAULT_LAUNCHER_CONFIG.widgets) {
    if (!seenWidgetIds.has(def.id)) {
      orderedWidgets.push({...def});
    }
  }

  const settingsLockSalt =
    typeof obj.settingsLockSalt === 'string' &&
    /^[a-f0-9]{16,64}$/.test(obj.settingsLockSalt)
      ? obj.settingsLockSalt
      : '';

  const settingsLockHash =
    settingsLockSalt &&
    typeof obj.settingsLockHash === 'string' &&
    /^[a-f0-9]{16,128}$/.test(obj.settingsLockHash)
      ? obj.settingsLockHash
      : '';

  const mindfulDelaySeconds: MindfulDelaySeconds =
    typeof obj.mindfulDelaySeconds === 'number' &&
    VALID_DELAY_SECONDS.has(obj.mindfulDelaySeconds as MindfulDelaySeconds)
      ? (obj.mindfulDelaySeconds as MindfulDelaySeconds)
      : DEFAULT_LAUNCHER_CONFIG.mindfulDelaySeconds;

  const cooldownMinutes: CooldownMinutes =
    typeof obj.cooldownMinutes === 'number' &&
    VALID_COOLDOWN_MINUTES.has(obj.cooldownMinutes as CooldownMinutes)
      ? (obj.cooldownMinutes as CooldownMinutes)
      : DEFAULT_LAUNCHER_CONFIG.cooldownMinutes;

  const impulseShieldSeconds: ImpulseShieldSeconds =
    typeof obj.impulseShieldSeconds === 'number' &&
    VALID_IMPULSE_SHIELD_SECONDS.has(obj.impulseShieldSeconds as ImpulseShieldSeconds)
      ? (obj.impulseShieldSeconds as ImpulseShieldSeconds)
      : DEFAULT_LAUNCHER_CONFIG.impulseShieldSeconds;

  const windDownLayoutMode: WindDownLayoutTarget =
    typeof obj.windDownLayoutMode === 'string' &&
    VALID_WIND_DOWN_LAYOUTS.has(obj.windDownLayoutMode as WindDownLayoutTarget)
      ? (obj.windDownLayoutMode as WindDownLayoutTarget)
      : DEFAULT_LAUNCHER_CONFIG.windDownLayoutMode;

  return {
    launcherName:
      typeof obj.launcherName === 'string'
        ? sanitizeLauncherName(obj.launcherName)
        : DEFAULT_LAUNCHER_CONFIG.launcherName,
    packageId:
      typeof obj.packageId === 'string'
        ? sanitizePackageId(obj.packageId)
        : DEFAULT_LAUNCHER_CONFIG.packageId,
    layoutMode,
    staticAppIds,
    hiddenAppIds,
    appGroups,
    appAliases,
    excludeStaticFromScrollGrid:
      typeof obj.excludeStaticFromScrollGrid === 'boolean'
        ? obj.excludeStaticFromScrollGrid
        : DEFAULT_LAUNCHER_CONFIG.excludeStaticFromScrollGrid,
    showAppLabels:
      typeof obj.showAppLabels === 'boolean'
        ? obj.showAppLabels
        : DEFAULT_LAUNCHER_CONFIG.showAppLabels,
    showQuickSearch:
      typeof obj.showQuickSearch === 'boolean'
        ? obj.showQuickSearch
        : DEFAULT_LAUNCHER_CONFIG.showQuickSearch,
    grayscaleMode:
      typeof obj.grayscaleMode === 'boolean'
        ? obj.grayscaleMode
        : DEFAULT_LAUNCHER_CONFIG.grayscaleMode,
    mindfulLaunchDelayEnabled:
      typeof obj.mindfulLaunchDelayEnabled === 'boolean'
        ? obj.mindfulLaunchDelayEnabled
        : DEFAULT_LAUNCHER_CONFIG.mindfulLaunchDelayEnabled,
    mindfulDelaySeconds,
    exemptStaticFromDelay:
      typeof obj.exemptStaticFromDelay === 'boolean'
        ? obj.exemptStaticFromDelay
        : DEFAULT_LAUNCHER_CONFIG.exemptStaticFromDelay,
    frictionAppIds: sanitizeAppIdArray(obj.frictionAppIds, DEFAULT_LAUNCHER_CONFIG.frictionAppIds),
    requireIntentionPrompt:
      typeof obj.requireIntentionPrompt === 'boolean'
        ? obj.requireIntentionPrompt
        : DEFAULT_LAUNCHER_CONFIG.requireIntentionPrompt,
    cooldownMinutes,
    windDownEnabled:
      typeof obj.windDownEnabled === 'boolean'
        ? obj.windDownEnabled
        : DEFAULT_LAUNCHER_CONFIG.windDownEnabled,
    windDownStartHour: clampHour(obj.windDownStartHour, DEFAULT_LAUNCHER_CONFIG.windDownStartHour),
    windDownEndHour: clampHour(obj.windDownEndHour, DEFAULT_LAUNCHER_CONFIG.windDownEndHour),
    windDownGrayscale:
      typeof obj.windDownGrayscale === 'boolean'
        ? obj.windDownGrayscale
        : DEFAULT_LAUNCHER_CONFIG.windDownGrayscale,
    windDownLayoutMode,
    workHoursEnabled:
      typeof obj.workHoursEnabled === 'boolean'
        ? obj.workHoursEnabled
        : DEFAULT_LAUNCHER_CONFIG.workHoursEnabled,
    workStartHour: clampHour(obj.workStartHour, DEFAULT_LAUNCHER_CONFIG.workStartHour),
    workEndHour: clampHour(obj.workEndHour, DEFAULT_LAUNCHER_CONFIG.workEndHour),
    workHiddenAppIds: sanitizeAppIdArray(
      obj.workHiddenAppIds,
      DEFAULT_LAUNCHER_CONFIG.workHiddenAppIds,
    ),
    showDailyStatsBanner:
      typeof obj.showDailyStatsBanner === 'boolean'
        ? obj.showDailyStatsBanner
        : DEFAULT_LAUNCHER_CONFIG.showDailyStatsBanner,
    impulseShieldSeconds,
    calmDigestEnabled:
      typeof obj.calmDigestEnabled === 'boolean'
        ? obj.calmDigestEnabled
        : DEFAULT_LAUNCHER_CONFIG.calmDigestEnabled,
    digestUrgentAppIds: sanitizeAppIdArray(
      obj.digestUrgentAppIds,
      DEFAULT_LAUNCHER_CONFIG.digestUrgentAppIds,
    ),
    lockAllSettingsWithPassword:
      Boolean(settingsLockHash) &&
      typeof obj.lockAllSettingsWithPassword === 'boolean'
        ? obj.lockAllSettingsWithPassword
        : false,
    wallpaper,
    lockScreenWallpaper,
    customLockScreenPhoto,
    widgets: orderedWidgets,
    settingsLockSalt: settingsLockHash ? settingsLockSalt : '',
    settingsLockHash,
  };
}

export function downloadConfigBackupJson(config: LauncherConfig): void {
  const {settingsLockSalt: _salt, settingsLockHash: _hash, ...exportableConfig} = config;
  const payload = JSON.stringify(
    {
      ...exportableConfig,
      lockAllSettingsWithPassword: false,
    },
    null,
    2,
  );
  const blob = new Blob([payload], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = sanitizeLauncherName(config.launcherName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.download = `${slug || 'raillauncher'}-backup.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

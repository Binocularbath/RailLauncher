import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Folder,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_LAUNCHER_CONFIG,
  INSTALLED_APP_WIDGETS,
  WALLPAPERS,
} from '../data/defaultApps';
import {
  AndroidApp,
  AppGroup,
  CooldownMinutes,
  ImpulseShieldSeconds,
  LauncherConfig,
  LauncherLayoutMode,
  MindfulDelaySeconds,
  SchedulePreviewMode,
  UsageStatsState,
  WallpaperId,
  WidgetId,
  WidgetSizePreset,
  WindDownLayoutTarget,
} from '../types/launcher';
import {sanitizePackageId} from '../utils/androidProjectGenerator';
import {downloadConfigBackupJson, sanitizeLauncherConfig} from '../utils/configBackup';
import {generateRandomSaltHex, hashPasswordWithSalt} from '../utils/hashUtils';
import {readPhotoAsDataUrl} from '../utils/imagePicker';
import {formatHourLabel} from '../utils/usageStats';
import {AppIconGlyph} from './AppIconGlyph';
import {UsageStatsCard} from './UsageStatsCard';

interface ConfigPanelProps {
  config: LauncherConfig;
  apps: AndroidApp[];
  usageStats: UsageStatsState;
  schedulePreview: SchedulePreviewMode;
  onChangeSchedulePreview: (mode: SchedulePreviewMode) => void;
  onResetUsageStats: () => void;
  onChangeConfig: (updater: (prev: LauncherConfig) => LauncherConfig) => void;
  onResetDefaults: () => void;
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  config,
  apps,
  usageStats,
  schedulePreview,
  onChangeSchedulePreview,
  onResetUsageStats,
  onChangeConfig,
  onResetDefaults,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [newGroupName, setNewGroupName] = useState('');
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(
    config.appGroups[0]?.id ?? null,
  );
  const [editingAliasAppId, setEditingAliasAppId] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const backupImportRef = useRef<HTMLInputElement | null>(null);

  const hasPassword = Boolean(config.settingsLockHash && config.settingsLockSalt);
  const getDisplayName = (app: AndroidApp) => config.appAliases[app.id]?.trim() || app.name;

  // Modal/drawer states for setting/changing/removing password and unhiding apps
  type PasswordModalMode =
    | null
    | {type: 'set'}
    | {type: 'change'}
    | {type: 'remove_password'}
    | {type: 'unhide'; app: AndroidApp; step: 'password' | 'confirm'};

  const [passwordModal, setPasswordModal] = useState<PasswordModalMode>(null);
  const [modalCurrentPwd, setModalCurrentPwd] = useState('');
  const [modalNewPwd, setModalNewPwd] = useState('');
  const [modalConfirmPwd, setModalConfirmPwd] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const closePasswordModal = () => {
    setPasswordModal(null);
    setModalCurrentPwd('');
    setModalNewPwd('');
    setModalConfirmPwd('');
    setPasswordError('');
  };

  const handlePasswordModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModal) return;
    setPasswordError('');

    if (passwordModal.type === 'set') {
      if (modalNewPwd.trim().length < 4) {
        setPasswordError('Password must be at least 4 characters.');
        return;
      }
      if (modalNewPwd !== modalConfirmPwd) {
        setPasswordError('Passwords do not match.');
        return;
      }
      const salt = generateRandomSaltHex();
      const hash = await hashPasswordWithSalt(modalNewPwd, salt);
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: salt,
        settingsLockHash: hash,
      }));
      closePasswordModal();
      return;
    }

    if (passwordModal.type === 'change') {
      const currentHash = await hashPasswordWithSalt(
        modalCurrentPwd,
        config.settingsLockSalt,
      );
      if (currentHash !== config.settingsLockHash) {
        setPasswordError('Current password is incorrect.');
        return;
      }
      if (modalNewPwd.trim().length < 4) {
        setPasswordError('New password must be at least 4 characters.');
        return;
      }
      if (modalNewPwd !== modalConfirmPwd) {
        setPasswordError('New passwords do not match.');
        return;
      }
      const salt = generateRandomSaltHex();
      const hash = await hashPasswordWithSalt(modalNewPwd, salt);
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: salt,
        settingsLockHash: hash,
      }));
      closePasswordModal();
      return;
    }

    if (passwordModal.type === 'remove_password') {
      const currentHash = await hashPasswordWithSalt(
        modalCurrentPwd,
        config.settingsLockSalt,
      );
      if (currentHash !== config.settingsLockHash) {
        setPasswordError('Password is incorrect.');
        return;
      }
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: '',
        settingsLockHash: '',
        lockAllSettingsWithPassword: false,
      }));
      closePasswordModal();
      return;
    }

    if (passwordModal.type === 'unhide') {
      if (passwordModal.step === 'password') {
        const candidateHash = await hashPasswordWithSalt(
          modalCurrentPwd,
          config.settingsLockSalt,
        );
        if (candidateHash !== config.settingsLockHash) {
          setPasswordError('Incorrect password.');
          return;
        }
        setModalCurrentPwd('');
        setPasswordModal({type: 'unhide', app: passwordModal.app, step: 'confirm'});
      } else {
        toggleHidden(passwordModal.app.id);
        closePasswordModal();
      }
    }
  };

  const handleToggleHiddenClick = (app: AndroidApp) => {
    const isCurrentlyHidden = hiddenSet.has(app.id);
    // Adding an app to Hidden Apps is always allowed immediately
    if (!isCurrentlyHidden) {
      toggleHidden(app.id);
      return;
    }
    // Removing from Hidden Apps requires password + confirmation if password is set
    if (hasPassword) {
      setModalCurrentPwd('');
      setPasswordError('');
      setPasswordModal({type: 'unhide', app, step: 'password'});
      return;
    }
    toggleHidden(app.id);
  };

  const handleLockPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      const dataUrl = await readPhotoAsDataUrl(file);
      onChangeConfig((prev) => ({
        ...prev,
        customLockScreenPhoto: dataUrl,
        lockScreenWallpaper: 'custom_photo',
      }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to load photo.');
    }
  };

  const toggleWidget = (widgetId: WidgetId) => {
    onChangeConfig((prev) => {
      const exists = prev.widgets.some((w) => w.id === widgetId);
      const catalogItem = INSTALLED_APP_WIDGETS.find((c) => c.id === widgetId);
      const nextWidgets = exists
        ? prev.widgets.map((w) =>
            w.id === widgetId ? {...w, enabled: !w.enabled} : w,
          )
        : [
            ...prev.widgets,
            {id: widgetId, enabled: true, size: catalogItem?.defaultSize ?? 'medium'},
          ];
      return {...prev, widgets: nextWidgets};
    });
  };

  const moveWidgetOrder = (widgetId: WidgetId, direction: -1 | 1) => {
    onChangeConfig((prev) => {
      const idx = prev.widgets.findIndex((w) => w.id === widgetId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.widgets.length) return prev;
      const next = [...prev.widgets];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return {...prev, widgets: next};
    });
  };

  const setWidgetSize = (widgetId: WidgetId, size: WidgetSizePreset) => {
    onChangeConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === widgetId ? {...w, size} : w)),
    }));
  };

  const saveAppAlias = (appId: string, rawAlias: string) => {
    const clean = rawAlias.replace(/[\r\n<>]/g, '').trim().slice(0, 32);
    onChangeConfig((prev) => {
      const nextAliases = {...prev.appAliases};
      if (clean) {
        nextAliases[appId] = clean;
      } else {
        delete nextAliases[appId];
      }
      return {...prev, appAliases: nextAliases};
    });
    setEditingAliasAppId(null);
    setAliasDraft('');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const sanitized = sanitizeLauncherConfig(parsed);
      onChangeConfig(() => sanitized);
      setBackupNotice('Config restored from backup JSON.');
    } catch {
      setBackupNotice('Invalid backup JSON file.');
    }
    window.setTimeout(() => setBackupNotice(''), 3200);
  };

  const categories = ['All', 'Communication', 'Media', 'Productivity', 'Utilities', 'System'];
  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const hiddenSet = useMemo(() => new Set(config.hiddenAppIds), [config.hiddenAppIds]);

  // Static 6 options must never include hidden apps
  const selectableStaticApps = useMemo(
    () => apps.filter((app) => !hiddenSet.has(app.id)),
    [apps, hiddenSet],
  );

  const visibleStaticIds = useMemo(
    () => config.staticAppIds.filter((id) => !hiddenSet.has(id)),
    [config.staticAppIds, hiddenSet],
  );

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (categoryFilter !== 'All' && app.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, categoryFilter]);

  const moveStaticSlot = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx > 5 || fromIdx === toIdx) return;
    onChangeConfig((prev) => {
      const next = prev.staticAppIds.filter((id) => !prev.hiddenAppIds.includes(id));
      while (next.length < 6) next.push('');
      const temp = next[fromIdx];
      next[fromIdx] = next[toIdx];
      next[toIdx] = temp;
      return {...prev, staticAppIds: next.filter(Boolean)};
    });
  };

  const assignStaticSlot = (slotIdx: number, appId: string) => {
    onChangeConfig((prev) => {
      if (prev.hiddenAppIds.includes(appId)) return prev;
      const next = prev.staticAppIds.filter((id) => !prev.hiddenAppIds.includes(id));
      while (next.length < 6) next.push('');
      const existingIdx = next.indexOf(appId);
      const previousId = next[slotIdx];
      next[slotIdx] = appId;
      if (existingIdx !== -1 && existingIdx !== slotIdx) {
        next[existingIdx] = previousId;
      }
      return {...prev, staticAppIds: next.filter(Boolean)};
    });
  };

  const toggleHidden = (appId: string) => {
    onChangeConfig((prev) => {
      const isHidden = prev.hiddenAppIds.includes(appId);
      const nextHidden = isHidden
        ? prev.hiddenAppIds.filter((id) => id !== appId)
        : [...prev.hiddenAppIds, appId];
      // Removing from staticAppIds ensures hidden apps never appear in Static 6 or Scroll apps
      const nextStatic = isHidden
        ? prev.staticAppIds
        : prev.staticAppIds.filter((id) => id !== appId);
      return {
        ...prev,
        hiddenAppIds: nextHidden,
        staticAppIds: nextStatic,
      };
    });
  };

  const setLayoutMode = (mode: LauncherLayoutMode) => {
    onChangeConfig((prev) => ({...prev, layoutMode: mode}));
  };

  const toggleFrictionApp = (appId: string) => {
    onChangeConfig((prev) => {
      const exists = prev.frictionAppIds.includes(appId);
      return {
        ...prev,
        frictionAppIds: exists
          ? prev.frictionAppIds.filter((id) => id !== appId)
          : [...prev.frictionAppIds, appId],
      };
    });
  };

  const toggleWorkHiddenApp = (appId: string) => {
    onChangeConfig((prev) => {
      const exists = prev.workHiddenAppIds.includes(appId);
      return {
        ...prev,
        workHiddenAppIds: exists
          ? prev.workHiddenAppIds.filter((id) => id !== appId)
          : [...prev.workHiddenAppIds, appId],
      };
    });
  };

  const toggleDigestUrgentApp = (appId: string) => {
    onChangeConfig((prev) => {
      const exists = prev.digestUrgentAppIds.includes(appId);
      return {
        ...prev,
        digestUrgentAppIds: exists
          ? prev.digestUrgentAppIds.filter((id) => id !== appId)
          : [...prev.digestUrgentAppIds, appId],
      };
    });
  };

  const createGroup = (rawName: string) => {
    const cleanName = rawName.replace(/[\r\n<>]/g, '').trim().slice(0, 30);
    if (!cleanName) return;
    const id = `group_${Date.now().toString(36)}`;
    const nextGroup: AppGroup = {id, name: cleanName, appIds: []};
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: [...prev.appGroups, nextGroup],
    }));
    setNewGroupName('');
    setExpandedGroupId(id);
  };

  const renameGroup = (groupId: string, rawName: string) => {
    const cleanName = rawName.replace(/[\r\n<>]/g, '').slice(0, 30);
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: prev.appGroups.map((g) =>
        g.id === groupId ? {...g, name: cleanName} : g,
      ),
    }));
  };

  const finalizeGroupName = (groupId: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: prev.appGroups.map((g) =>
        g.id === groupId ? {...g, name: g.name.trim() || 'Folder'} : g,
      ),
    }));
  };

  const deleteGroup = (groupId: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: prev.appGroups.filter((g) => g.id !== groupId),
    }));
    if (expandedGroupId === groupId) setExpandedGroupId(null);
  };

  const toggleAppInGroup = (groupId: string, appId: string) => {
    onChangeConfig((prev) => {
      const target = prev.appGroups.find((g) => g.id === groupId);
      if (!target) return prev;
      const alreadyInTarget = target.appIds.includes(appId);
      return {
        ...prev,
        appGroups: prev.appGroups.map((g) => {
          if (g.id === groupId) {
            return {
              ...g,
              appIds: alreadyInTarget
                ? g.appIds.filter((id) => id !== appId)
                : [...g.appIds, appId],
            };
          }
          return alreadyInTarget
            ? g
            : {...g, appIds: g.appIds.filter((id) => id !== appId)};
        }),
      };
    });
  };

  const sortedNonHiddenApps = useMemo(
    () =>
      selectableStaticApps
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'})),
    [selectableStaticApps],
  );

  const appGroupLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of config.appGroups) {
      for (const appId of group.appIds) {
        map.set(appId, group.name);
      }
    }
    return map;
  }, [config.appGroups]);

  const visibleScrollCount = apps.filter((a) => {
    if (hiddenSet.has(a.id)) return false;
    if (config.excludeStaticFromScrollGrid && visibleStaticIds.includes(a.id)) {
      return false;
    }
    return true;
  }).length;

  return (
    <div className="space-y-8">
      {/* Launcher Identity & Mode */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Launcher Identity & Home Mode
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Switch between Icon Grid, Names-Only, and Type-to-Open view. Changes sync live to the simulator and Android code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={backupImportRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportBackup}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                downloadConfigBackupJson(config);
                setBackupNotice('Downloaded config backup JSON.');
                window.setTimeout(() => setBackupNotice(''), 2600);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => backupImportRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Restore JSON
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          </div>
        </div>
        {backupNotice && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium">
            {backupNotice}
          </div>
        )}

        {/* Home Screen View Mode Selector (3 Modes) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setLayoutMode('grid_icons')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              config.layoutMode === 'grid_icons'
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Icons (6×4)
            </div>
            <p className="text-xs text-slate-500 mt-1">
              6 static apps on the left, with 3 scrollable columns on the right.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLayoutMode('text_only')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              config.layoutMode === 'text_only'
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Names Only
            </div>
            <p className="text-xs text-slate-500 mt-1">
              All app names scrolling A–Z seamlessly above your Static 6 essentials.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setLayoutMode('type_to_open')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              config.layoutMode === 'type_to_open'
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Type to Open
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Hides all apps completely until you type a name to open.
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="launcher-name-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Launcher App Name
            </label>
            <input
              id="launcher-name-input"
              type="text"
              maxLength={40}
              value={config.launcherName}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  launcherName: e.target.value.replace(/[\r\n<>]/g, ''),
                }))
              }
              placeholder={DEFAULT_LAUNCHER_CONFIG.launcherName}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor="package-id-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Android Package ID
            </label>
            <input
              id="package-id-input"
              type="text"
              maxLength={80}
              value={config.packageId}
              onChange={(e) =>
                onChangeConfig((prev) => ({...prev, packageId: e.target.value}))
              }
              onBlur={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  packageId: sanitizePackageId(e.target.value),
                }))
              }
              placeholder="com.raillauncher.app"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.grayscaleMode}
                onChange={(e) =>
                  onChangeConfig((prev) => ({...prev, grayscaleMode: e.target.checked}))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Greyscale mode (monochrome)</span>
            </label>

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.mindfulLaunchDelayEnabled}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    mindfulLaunchDelayEnabled: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Mindful open delay before apps launch</span>
            </label>

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showDailyStatsBanner}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    showDailyStatsBanner: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Show quiet daily unlock & screen time line on Home</span>
            </label>

            {config.layoutMode === 'grid_icons' && (
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showAppLabels}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({...prev, showAppLabels: e.target.checked}))
                  }
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Show app names below icons</span>
              </label>
            )}

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.excludeStaticFromScrollGrid}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    excludeStaticFromScrollGrid: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Keep static 6 out of scrollable apps</span>
            </label>
          </div>

          {config.mindfulLaunchDelayEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-medium text-slate-700">
                  Pause duration:
                </span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
                  {([1, 2, 3, 5] as MindfulDelaySeconds[]).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        onChangeConfig((prev) => ({...prev, mindfulDelaySeconds: sec}))
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors tabular-nums ${
                        config.mindfulDelaySeconds === sec
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.exemptStaticFromDelay}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      exemptStaticFromDelay: e.target.checked,
                    }))
                  }
                  className="w-3.5 h-3.5 accent-blue-600 rounded"
                />
                <span>Open Static 6 utility apps immediately (skip delay)</span>
              </label>
            </div>
          )}
        </div>

        {/* Home Pastel Colors & Lock Screen Image */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Home Screen Wallpaper (Solid Pastels)
              </h3>
              <span className="text-xs text-slate-500">No images on Home</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-2">
              {(Object.keys(WALLPAPERS) as WallpaperId[]).map((wpId) => {
                const wp = WALLPAPERS[wpId];
                const active = config.wallpaper === wpId;
                return (
                  <button
                    key={wpId}
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({...prev, wallpaper: wpId}))
                    }
                    className={`flex items-center gap-2 p-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md border border-black/10 shrink-0"
                      style={{backgroundColor: wp.swatch}}
                    />
                    <span className="text-xs font-medium text-slate-800 truncate">
                      {wp.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Lock Screen Background
              </h3>
              <div className="flex items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLockPhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                  {config.customLockScreenPhoto ? 'Change Photo' : 'Choose from Photos'}
                </button>
              </div>
            </div>
            {photoError && (
              <p className="text-xs text-red-600 mb-2">{photoError}</p>
            )}
            {config.customLockScreenPhoto ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className={`p-2 rounded-lg border text-left transition-colors relative ${
                    config.lockScreenWallpaper === 'custom_photo'
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        lockScreenWallpaper: 'custom_photo',
                      }))
                    }
                    className="w-full text-left"
                  >
                    <div
                      className="w-full h-9 rounded-md mb-1.5 bg-cover bg-center border border-black/10"
                      style={{
                        backgroundImage: `url(${config.customLockScreenPhoto})`,
                      }}
                    />
                    <div className="text-xs font-medium text-slate-800 truncate pr-4">
                      My Photo
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label="Remove custom lock screen photo"
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        customLockScreenPhoto: '',
                        lockScreenWallpaper: 'match_home',
                      }))
                    }
                    className="absolute bottom-1.5 right-1.5 p-0.5 rounded text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                No preset lock screen wallpapers — upload your own photo above or leave empty to match your solid Home pastel.
              </div>
            )}
            <p className="text-[11px] text-slate-500 mt-1.5">
              Photos are for the Lock Screen only. On Android, Settings launches your device Photos picker.
            </p>
          </div>
        </div>
      </section>

      {/* Screen Time & Habits Analytics */}
      <UsageStatsCard
        config={config}
        apps={apps}
        usageStats={usageStats}
        onToggleFrictionApp={toggleFrictionApp}
        onToggleHiddenApp={handleToggleHiddenClick}
        onResetUsageStats={onResetUsageStats}
      />

      {/* Mindful Friction, Cooldowns, Schedules & Calm Digest */}
      <section className="pt-6 border-t border-slate-200 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Intentional Friction, Focus Schedules & Impulse Shield
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Add intention prompts and re-open cooldowns on time-sink apps, schedule quiet hours, and batch non-urgent notifications.
            </p>
          </div>
        </div>

        {/* 1. Friction, Intention Prompt & Cooldown */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Per-App Friction & Cooldown
                </div>
                <div className="text-xs text-slate-500">
                  Ask why you're opening flagged apps, set a 1m–10m budget, and enforce a cooldown.
                </div>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                {config.frictionAppIds.length} flagged
              </span>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireIntentionPrompt}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    requireIntentionPrompt: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Ask intention + optional session timer (1m / 5m / 10m) on flagged apps</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs font-medium text-slate-700">Re-open cooldown:</span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
                {([0, 5, 10, 15, 30] as CooldownMinutes[]).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({...prev, cooldownMinutes: mins}))
                    }
                    className={`px-2 py-1 text-[11px] font-medium rounded-md tabular-nums transition-colors ${
                      config.cooldownMinutes === mins
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mins === 0 ? 'Off' : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                Flagged high-friction apps:
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto studio-scroll">
                {apps
                  .filter((a) => a.category !== 'System')
                  .map((app) => {
                    const active = config.frictionAppIds.includes(app.id);
                    return (
                      <button
                        key={`friction-chip-${app.id}`}
                        type="button"
                        onClick={() => toggleFrictionApp(app.id)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                          active
                            ? 'bg-amber-100 border-amber-300 text-amber-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {getDisplayName(app)}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* 2. Impulse Shield & Calm Notification Digest */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Impulse Shield & Calm Notification Digest
              </div>
              <div className="text-xs text-slate-500">
                Add a cooling-off wait before relaxing limits, and batch non-urgent notifications.
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Settings Impulse Shield wait:
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
                {([0, 15, 30, 60] as ImpulseShieldSeconds[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({...prev, impulseShieldSeconds: sec}))
                    }
                    className={`px-2 py-1 text-[11px] font-medium rounded-md tabular-nums transition-colors ${
                      config.impulseShieldSeconds === sec
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.calmDigestEnabled}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      calmDigestEnabled: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Calm Notification Digest on Widget screen (batches non-urgent alerts)</span>
              </label>

              {config.calmDigestEnabled && (
                <div>
                  <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                    Always let through immediately (urgent apps):
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto studio-scroll">
                    {apps
                      .filter(
                        (a) =>
                          a.category === 'Communication' ||
                          a.id === 'calendar' ||
                          a.id === 'clock',
                      )
                      .map((app) => {
                        const urgent = config.digestUrgentAppIds.includes(app.id);
                        return (
                          <button
                            key={`urgent-chip-${app.id}`}
                            type="button"
                            onClick={() => toggleDigestUrgentApp(app.id)}
                            className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                              urgent
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {getDisplayName(app)}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. Scheduled Focus & Wind-Down Modes */}
        <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Scheduled Focus & Wind-Down Modes
              </div>
              <div className="text-xs text-slate-500">
                Automatically simplify the Home screen at night or hide distracting apps during work hours.
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">Simulator preview:</span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(
                  [
                    {id: 'auto', label: 'Clock Auto'},
                    {id: 'normal', label: 'Day'},
                    {id: 'work', label: 'Work'},
                    {id: 'wind_down', label: 'Wind-Down'},
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSchedulePreview(item.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                      schedulePreview === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Evening Wind-Down */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-900">
                  Evening Wind-Down Schedule
                </span>
                <input
                  type="checkbox"
                  checked={config.windDownEnabled}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      windDownEnabled: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-700">
                <span>Active:</span>
                <select
                  aria-label="Wind-down start hour"
                  value={config.windDownStartHour}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      windDownStartHour: Number(e.target.value),
                    }))
                  }
                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs tabular-nums"
                >
                  {Array.from({length: 24}, (_, h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
                <span>to</span>
                <select
                  aria-label="Wind-down end hour"
                  value={config.windDownEndHour}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      windDownEndHour: Number(e.target.value),
                    }))
                  }
                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs tabular-nums"
                >
                  {Array.from({length: 24}, (_, h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.windDownGrayscale}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      windDownGrayscale: e.target.checked,
                    }))
                  }
                  className="w-3.5 h-3.5 accent-blue-600 rounded"
                />
                <span>Force Greyscale during Wind-Down</span>
              </label>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
                <span>Home layout:</span>
                <select
                  aria-label="Wind-down layout mode"
                  value={config.windDownLayoutMode}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      windDownLayoutMode: e.target.value as WindDownLayoutTarget,
                    }))
                  }
                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs"
                >
                  <option value="type_to_open">Switch to Type to Open</option>
                  <option value="text_only">Switch to Names Only</option>
                  <option value="keep">Keep current mode</option>
                </select>
              </div>
            </div>

            {/* Work Focus Hours */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-900">
                  Work Focus Hours (Auto-Hide Distractions)
                </span>
                <input
                  type="checkbox"
                  checked={config.workHoursEnabled}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      workHoursEnabled: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-700">
                <span>Active:</span>
                <select
                  aria-label="Work hours start"
                  value={config.workStartHour}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      workStartHour: Number(e.target.value),
                    }))
                  }
                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs tabular-nums"
                >
                  {Array.from({length: 24}, (_, h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
                <span>to</span>
                <select
                  aria-label="Work hours end"
                  value={config.workEndHour}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      workEndHour: Number(e.target.value),
                    }))
                  }
                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs tabular-nums"
                >
                  {Array.from({length: 24}, (_, h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-[11px] font-medium text-slate-600">
                Temporarily hide during work ({config.workHiddenAppIds.length} selected):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto studio-scroll">
                {apps
                  .filter((a) => a.category !== 'System')
                  .map((app) => {
                    const selected = config.workHiddenAppIds.includes(app.id);
                    return (
                      <button
                        key={`work-hide-${app.id}`}
                        type="button"
                        onClick={() => toggleWorkHiddenApp(app.id)}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors ${
                          selected
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {getDisplayName(app)}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Widget Screen (Widgets From Installed Apps Only) */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Widget Screen (Your App Widgets)
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Widgets come from your installed apps rather than built-in launcher cards. Swipe left-to-right from Home to view them.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {config.widgets.filter((w) => w.enabled).length} active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {config.widgets.map((widgetCfg, idx) => {
            const item = INSTALLED_APP_WIDGETS.find((w) => w.id === widgetCfg.id);
            if (!item) return null;
            const sourceApp = appById.get(item.appId);
            const active = widgetCfg.enabled;
            const currentSize: WidgetSizePreset = widgetCfg.size ?? item.defaultSize;
            return (
              <div
                key={item.id}
                className={`flex flex-col gap-2.5 p-3 rounded-xl border transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleWidget(item.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    {sourceApp && (
                      <AppIconGlyph
                        iconKey={sourceApp.iconKey}
                        accentColor={sourceApp.accentColor}
                        surfaceColor={sourceApp.surfaceColor}
                        size="sm"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {item.widgetName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {sourceApp ? getDisplayName(sourceApp) : 'App'} · {item.sizeLabel}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidget(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg border shrink-0 transition-colors ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {active ? 'Added' : 'Add'}
                  </button>
                </div>

                {active && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-200/60">
                    <div className="inline-flex items-center gap-1 p-0.5 bg-white/90 border border-slate-200 rounded-lg">
                      {(['compact', 'medium', 'tall'] as WidgetSizePreset[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setWidgetSize(item.id, sz)}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-md capitalize transition-colors ${
                            currentSize === sz
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWidgetOrder(item.id, -1)}
                        aria-label={`Move ${item.widgetName} up`}
                        className="p-1 rounded-md text-slate-600 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === config.widgets.length - 1}
                        onClick={() => moveWidgetOrder(item.id, 1)}
                        aria-label={`Move ${item.widgetName} down`}
                        className="p-1 rounded-md text-slate-600 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 6 Static Apps & Order */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Static 6 Apps & Order
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {config.layoutMode === 'text_only'
                ? 'Pinned at the bottom of the screen in Names-Only mode.'
                : config.layoutMode === 'type_to_open'
                  ? 'Hidden in Type-to-Open mode (used only in Icons Grid and Names-Only views).'
                  : 'Pinned from top to bottom on the left column in Icon Grid mode.'}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {visibleStaticIds.length} static · {visibleScrollCount} scrollable
          </span>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {Array.from({length: 6}, (_, idx) => {
            const currentId = visibleStaticIds[idx] ?? '';
            const currentApp = currentId ? appById.get(currentId) : undefined;
            return (
              <div
                key={`desktop-slot-${idx}`}
                className="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="text-xs font-mono text-slate-400 w-14 shrink-0 tabular-nums">
                    Slot {idx + 1}
                  </span>
                  {currentApp ? (
                    <AppIconGlyph
                      iconKey={currentApp.iconKey}
                      accentColor={currentApp.accentColor}
                      surfaceColor={currentApp.surfaceColor}
                      size="sm"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-dashed border-slate-300 shrink-0" />
                  )}
                  <select
                    aria-label={`Choose app for Slot ${idx + 1}`}
                    value={currentId}
                    onChange={(e) => assignStaticSlot(idx, e.target.value)}
                    className="flex-1 min-w-0 max-w-[260px] px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {!currentId && <option value="">Select an app...</option>}
                    {selectableStaticApps.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name} ({app.packageName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveStaticSlot(idx, idx - 1)}
                    aria-label={`Move slot ${idx + 1} up`}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 5}
                    onClick={() => moveStaticSlot(idx, idx + 1)}
                    aria-label={`Move slot ${idx + 1} down`}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* App Groups (Icon Mode Folders) */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              App Groups (Icon Mode)
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Combine apps into folder tiles in the 3-column Icon Grid. Names-Only view always shows an ungrouped A–Z list.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {config.appGroups.length} groups
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createGroup(newGroupName);
          }}
          className="flex items-center gap-2 mb-4"
        >
          <input
            type="text"
            maxLength={30}
            value={newGroupName}
            onChange={(e) =>
              setNewGroupName(e.target.value.replace(/[\r\n<>]/g, ''))
            }
            placeholder="New group name (e.g. Social, Travel)..."
            className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={!newGroupName.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Group
          </button>
        </form>

        {config.appGroups.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500 bg-white">
            No icon groups configured. Create a group above to turn multiple icons into a single folder tile.
          </div>
        ) : (
          <div className="space-y-3">
            {config.appGroups.map((group) => {
              const visibleMembers = group.appIds
                .filter((id) => !hiddenSet.has(id) && appById.has(id))
                .map((id) => appById.get(id)!)
                .sort((a, b) =>
                  a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}),
                );
              const isExpanded = expandedGroupId === group.id;

              return (
                <div
                  key={group.id}
                  className="border border-slate-200 rounded-xl bg-white overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                      <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-slate-200 p-0.5 grid grid-cols-2 grid-rows-2 gap-[2px] place-items-center shrink-0">
                        {visibleMembers.length > 0 ? (
                          visibleMembers.slice(0, 4).map((member) => (
                            <AppIconGlyph
                              key={member.id}
                              iconKey={member.iconKey}
                              accentColor={member.accentColor}
                              surfaceColor={member.surfaceColor}
                              size="xs"
                            />
                          ))
                        ) : (
                          <Folder className="w-4 h-4 text-slate-400 col-span-2 row-span-2" />
                        )}
                      </div>

                      <input
                        type="text"
                        aria-label={`Group name for ${group.name}`}
                        maxLength={30}
                        value={group.name}
                        onChange={(e) => renameGroup(group.id, e.target.value)}
                        onBlur={() => finalizeGroupName(group.id)}
                        className="flex-1 min-w-0 max-w-[220px] px-2.5 py-1 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                      <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {visibleMembers.length} apps
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroupId(isExpanded ? null : group.id)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Done
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            Edit Apps
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteGroup(group.id)}
                        aria-label={`Delete group ${group.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/60 p-3">
                      <div className="text-xs text-slate-500 mb-2">
                        Select visible apps for <span className="font-medium text-slate-700">{group.name}</span> (apps already in Hidden Apps are excluded):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[240px] overflow-y-auto studio-scroll pr-1">
                        {sortedNonHiddenApps.map((app) => {
                          const inThisGroup = group.appIds.includes(app.id);
                          const otherGroupName = !inThisGroup
                            ? appGroupLookup.get(app.id)
                            : undefined;
                          const isStatic = visibleStaticIds.slice(0, 6).includes(app.id);

                          return (
                            <button
                              key={app.id}
                              type="button"
                              onClick={() => toggleAppInGroup(group.id, app.id)}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                                inThisGroup
                                  ? 'bg-blue-50/70 border-blue-300 text-slate-900'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <AppIconGlyph
                                  iconKey={app.iconKey}
                                  accentColor={app.accentColor}
                                  surfaceColor={app.surfaceColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium truncate">
                                    {app.name}
                                  </div>
                                  {(otherGroupName || isStatic) && (
                                    <div className="text-[10px] text-slate-500 truncate">
                                      {otherGroupName
                                        ? `In ${otherGroupName}`
                                        : 'In Static 6'}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                  inThisGroup
                                    ? 'bg-blue-600 text-white'
                                    : 'border border-slate-300 bg-white'
                                }`}
                              >
                                {inThisGroup && <Check className="w-3 h-3" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Hidden Apps (Add Anytime · Password + Confirm to Remove) */}
      <section className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Hidden Apps
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Apps can be hidden at any time. {hasPassword ? 'Removing an app from Hidden Apps requires your password and confirmation.' : 'Set a password below to lock removing apps from this list.'}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {config.hiddenAppIds.length} hidden · {apps.length} total apps
          </span>
        </div>

        {/* Password Lock Control Bar */}
        <div className="mb-4 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Lock className="w-4 h-4 text-slate-600 shrink-0" />
              <span>
                {hasPassword
                  ? 'Unhide protection active: password + confirmation required to unhide apps.'
                  : 'No password set: anyone can unhide apps.'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!hasPassword ? (
                <button
                  type="button"
                  onClick={() => {
                    closePasswordModal();
                    setPasswordModal({type: 'set'});
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Set Password
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      closePasswordModal();
                      setPasswordModal({type: 'change'});
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 whitespace-nowrap"
                  >
                    Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closePasswordModal();
                      setPasswordModal({type: 'remove_password'});
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 whitespace-nowrap"
                  >
                    Remove Password
                  </button>
                </>
              )}
            </div>
          </div>

          {hasPassword && (
            <label className="pt-2.5 border-t border-slate-200 flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.lockAllSettingsWithPassword}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    lockAllSettingsWithPassword: e.target.checked,
                  }))
                }
                className="w-3.5 h-3.5 accent-blue-600 rounded"
              />
              <span>Also require this password to open Launcher Settings on the phone</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter installed apps by name or package ID..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[340px] overflow-y-auto studio-scroll divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
          {filteredApps.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-500">
              No apps match "{searchQuery}".
            </div>
          )}
          {filteredApps.map((app) => {
            const isHidden = hiddenSet.has(app.id);
            const isStatic = visibleStaticIds.slice(0, 6).includes(app.id);
            const alias = config.appAliases[app.id];
            const isEditingAlias = editingAliasAppId === app.id;
            return (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <AppIconGlyph
                    iconKey={app.iconKey}
                    accentColor={app.accentColor}
                    surfaceColor={app.surfaceColor}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    {isEditingAlias ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveAppAlias(app.id, aliasDraft);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          maxLength={32}
                          value={aliasDraft}
                          onChange={(e) => setAliasDraft(e.target.value)}
                          placeholder={app.name}
                          className="px-2 py-1 text-xs bg-white border border-blue-400 rounded-md focus:outline-none w-44"
                        />
                        <button
                          type="submit"
                          className="px-2 py-1 text-[11px] font-medium rounded-md bg-slate-900 text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAliasAppId(null);
                            setAliasDraft('');
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700"
                          aria-label="Cancel rename"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="text-sm font-medium text-slate-900 truncate flex items-center gap-2">
                          <span>{alias || app.name}</span>
                          {alias && (
                            <span className="text-[11px] font-normal text-slate-400 truncate">
                              ({app.name})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          <span className="font-mono">{app.packageName}</span>
                          <span> · {app.category}</span>
                          {isStatic && <span> · In Static 6</span>}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isEditingAlias && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAliasAppId(app.id);
                        setAliasDraft(alias || '');
                      }}
                      title="Set custom display name"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                      {alias ? 'Renamed' : 'Rename'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleHiddenClick(app)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      isHidden
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {isHidden ? (
                      <>
                        {hasPassword ? <Lock className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        Hidden
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Hide
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Password & Confirmation Modal */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handlePasswordModalSubmit}
            className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-3.5"
          >
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Lock className="w-4 h-4 text-slate-700" />
              <span>
                {passwordModal.type === 'set' && 'Set Hidden Apps Password'}
                {passwordModal.type === 'change' && 'Change Hidden Apps Password'}
                {passwordModal.type === 'remove_password' && 'Remove Password Lock'}
                {passwordModal.type === 'unhide' &&
                  (passwordModal.step === 'password'
                    ? `Unhide ${passwordModal.app.name}`
                    : `Confirm Unhide ${passwordModal.app.name}`)}
              </span>
            </div>

            {passwordModal.type === 'set' && (
              <>
                <p className="text-xs text-slate-600">
                  Choose a password required whenever you remove an app from Hidden Apps. You can still hide apps at any time.
                </p>
                <input
                  type="password"
                  autoFocus
                  maxLength={128}
                  value={modalNewPwd}
                  onChange={(e) => setModalNewPwd(e.target.value)}
                  placeholder="Password (min 4, up to 128 chars)..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                <input
                  type="password"
                  value={modalConfirmPwd}
                  onChange={(e) => setModalConfirmPwd(e.target.value)}
                  placeholder="Confirm password..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </>
            )}

            {passwordModal.type === 'change' && (
              <>
                <input
                  type="password"
                  autoFocus
                  value={modalCurrentPwd}
                  onChange={(e) => setModalCurrentPwd(e.target.value)}
                  placeholder="Current password..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                <input
                  type="password"
                  maxLength={128}
                  value={modalNewPwd}
                  onChange={(e) => setModalNewPwd(e.target.value)}
                  placeholder="New password (min 4, up to 128 chars)..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                <input
                  type="password"
                  value={modalConfirmPwd}
                  onChange={(e) => setModalConfirmPwd(e.target.value)}
                  placeholder="Confirm new password..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </>
            )}

            {passwordModal.type === 'remove_password' && (
              <>
                <p className="text-xs text-slate-600">
                  Enter your current password to confirm removing password protection from Hidden Apps.
                </p>
                <input
                  type="password"
                  autoFocus
                  value={modalCurrentPwd}
                  onChange={(e) => setModalCurrentPwd(e.target.value)}
                  placeholder="Current password..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </>
            )}

            {passwordModal.type === 'unhide' && passwordModal.step === 'password' && (
              <>
                <p className="text-xs text-slate-600">
                  Enter your password to remove <strong>{passwordModal.app.name}</strong> from Hidden Apps.
                </p>
                <input
                  type="password"
                  autoFocus
                  value={modalCurrentPwd}
                  onChange={(e) => setModalCurrentPwd(e.target.value)}
                  placeholder="Enter password..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </>
            )}

            {passwordModal.type === 'unhide' && passwordModal.step === 'confirm' && (
              <p className="text-sm text-slate-700">
                Confirm removing <strong>{passwordModal.app.name}</strong> from Hidden Apps? It will become visible on your Home Screen again.
              </p>
            )}

            {passwordError && (
              <p className="text-xs text-red-600">{passwordError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closePasswordModal}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
              >
                {passwordModal.type === 'unhide'
                  ? passwordModal.step === 'password'
                    ? 'Next'
                    : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Confirm Remove
                      </>
                    )
                  : passwordModal.type === 'remove_password'
                    ? 'Confirm Remove'
                    : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

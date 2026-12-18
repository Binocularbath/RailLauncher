import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BatteryCharging,
  BellOff,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  ChevronRight,
  Clock,
  CloudSun,
  Eye,
  EyeOff,
  Flame,
  FolderPlus,
  ImagePlus,
  Info,
  Lock,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Signal,
  SkipForward,
  StickyNote,
  Timer,
  Trash2,
  Unlock,
  Wifi,
  X,
} from 'lucide-react';
import {
  getTodayDateKey,
  INSTALLED_APP_WIDGETS,
  WALLPAPERS,
} from '../data/defaultApps';
import {
  AndroidApp,
  AppGroup,
  LauncherConfig,
  LauncherLayoutMode,
  MindfulDelaySeconds,
  SchedulePreviewMode,
  UsageStatsState,
  WallpaperId,
  WidgetId,
  WidgetSizePreset,
} from '../types/launcher';
import {generateRandomSaltHex, hashPasswordWithSalt} from '../utils/hashUtils';
import {readPhotoAsDataUrl} from '../utils/imagePicker';
import {
  formatDurationCompact,
  formatHourLabel,
  getSortedUsageRows,
  resolveScheduleState,
} from '../utils/usageStats';
import {AppIconGlyph} from './AppIconGlyph';

interface PhoneSimulatorProps {
  config: LauncherConfig;
  apps: AndroidApp[];
  usageStats: UsageStatsState;
  schedulePreview: SchedulePreviewMode;
  onChangeSchedulePreview: (mode: SchedulePreviewMode) => void;
  onChangeUsageStats: React.Dispatch<React.SetStateAction<UsageStatsState>>;
  onChangeConfig: (updater: (prev: LauncherConfig) => LauncherConfig) => void;
}

type PhonePage = 'widgets' | 'home';
type PhoneSettingsTab = 'static' | 'groups' | 'hidden' | 'habits' | 'display';

interface DigestNotificationItem {
  id: string;
  appId: string;
  appName: string;
  summary: string;
  timeAgo: string;
}

const INITIAL_DIGEST_ITEMS: DigestNotificationItem[] = [
  {
    id: 'dig_1',
    appId: 'gmail',
    appName: 'Gmail',
    summary: '3 newsletters & receipts summarized quietly',
    timeAgo: '14m ago',
  },
  {
    id: 'dig_2',
    appId: 'slack',
    appName: 'Slack',
    summary: '#design-sync: 5 non-urgent messages',
    timeAgo: '28m ago',
  },
  {
    id: 'dig_3',
    appId: 'bloat_news',
    appName: 'News Feed',
    summary: 'Morning digest ready (held from lock screen)',
    timeAgo: '1h ago',
  },
];

const SIM_SAMPLE_ALERTS: Array<{appId: string; appName: string; summary: string}> = [
  {appId: 'youtube', appName: 'YouTube', summary: 'New video uploaded from a subscribed channel'},
  {appId: 'gmail', appName: 'Gmail', summary: 'Weekly product update in Promotions'},
  {appId: 'slack', appName: 'Slack', summary: '#random: someone shared a link'},
  {appId: 'bloat_news', appName: 'News Feed', summary: 'Trending article recommendation held'},
];

const INTENTION_CHIPS = [
  'Quick lookup',
  'Reply to someone',
  'Check schedule',
  'Intentional break',
];

const TRACKS = [
  {title: 'Midnight Telemetry', artist: 'Kiasmos'},
  {title: 'Weightless Horizon', artist: 'Nils Frahm'},
  {title: 'Paper Planes (Ambient)', artist: 'Olafur Arnalds'},
];

export const PhoneSimulator: React.FC<PhoneSimulatorProps> = ({
  config,
  apps,
  usageStats,
  schedulePreview,
  onChangeSchedulePreview,
  onChangeUsageStats,
  onChangeConfig,
}) => {
  const [activePage, setActivePage] = useState<PhonePage>('home');
  const [lockScreenOpen, setLockScreenOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<PhoneSettingsTab>('static');
  const [habitsSortBy, setHabitsSortBy] = useState<'time' | 'opens'>('time');
  const [pickingSlotIndex, setPickingSlotIndex] = useState<number | null>(null);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [folderMenuGroup, setFolderMenuGroup] = useState<AppGroup | null>(null);
  const [renamingGroupDraft, setRenamingGroupDraft] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [hiddenSearch, setHiddenSearch] = useState('');
  const [homeSearchQuery, setHomeSearchQuery] = useState('');

  // Launch, cooldown, intention & session timer states
  const [launchedApp, setLaunchedApp] = useState<AndroidApp | null>(null);
  const [launchedElapsedSec, setLaunchedElapsedSec] = useState(0);
  const [activeBudgetMinutes, setActiveBudgetMinutes] = useState<number | null>(null);
  const [budgetNoticeDismissed, setBudgetNoticeDismissed] = useState(false);

  const [pendingLaunchApp, setPendingLaunchApp] = useState<AndroidApp | null>(null);
  const [pendingNeedsDelay, setPendingNeedsDelay] = useState(false);
  const [pendingNeedsIntention, setPendingNeedsIntention] = useState(false);
  const [remainingMs, setRemainingMs] = useState(2000);
  const [intentionInput, setIntentionInput] = useState('');
  const [intentionBudgetMin, setIntentionBudgetMin] = useState<number | null>(5);

  const [cooldownApp, setCooldownApp] = useState<{
    app: AndroidApp;
    minsAgo: number;
    minsLeft: number;
  } | null>(null);

  const [impulseShieldPrompt, setImpulseShieldPrompt] = useState<{
    label: string;
    secondsLeft: number;
    onConfirm: () => void;
  } | null>(null);

  // Calm digest state
  const [digestItems, setDigestItems] = useState<DigestNotificationItem[]>(INITIAL_DIGEST_ITEMS);
  const simAlertCursorRef = useRef(0);

  // App & folder context menus
  const [actionMenuApp, setActionMenuApp] = useState<AndroidApp | null>(null);
  const [renamingApp, setRenamingApp] = useState<AndroidApp | null>(null);
  const [renameAppDraft, setRenameAppDraft] = useState('');
  const [appInfoApp, setAppInfoApp] = useState<AndroidApp | null>(null);
  const [uninstallConfirmApp, setUninstallConfirmApp] = useState<AndroidApp | null>(null);
  const [uninstalledSimIds, setUninstalledSimIds] = useState<Set<string>>(() => new Set());
  const [uninstallNotice, setUninstallNotice] = useState('');
  const [widgetPickerOpen, setWidgetPickerOpen] = useState(false);
  const [editingWidgets, setEditingWidgets] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [settingsUnlockPromptOpen, setSettingsUnlockPromptOpen] = useState(false);
  const [settingsUnlockInput, setSettingsUnlockInput] = useState('');
  const [settingsUnlockError, setSettingsUnlockError] = useState('');
  const lockPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const hasHiddenPassword = Boolean(config.settingsLockHash && config.settingsLockSalt);
  const getDisplayName = (app: AndroidApp) => config.appAliases[app.id]?.trim() || app.name;
  const delayTotalMs = (config.mindfulDelaySeconds || 2) * 1000;

  // Schedule & Focus resolution
  const scheduleState = useMemo(
    () => resolveScheduleState(config, schedulePreview),
    [config, schedulePreview],
  );
  const effectiveLayoutMode = scheduleState.effectiveLayoutMode;
  const effectiveGrayscale = scheduleState.effectiveGrayscale;
  const workHiddenSet = scheduleState.workHiddenSet;

  // Aggregated daily awareness metrics
  const usageTotals = useMemo(() => {
    let totalSeconds = 0;
    let totalOpens = 0;
    Object.values(usageStats.byApp).forEach((rec) => {
      totalSeconds += Math.max(0, rec.secondsToday);
      totalOpens += Math.max(0, rec.opensToday);
    });
    return {totalSeconds, totalOpens};
  }, [usageStats.byApp]);

  const sortedHabitsRows = useMemo(
    () => getSortedUsageRows(apps, usageStats, config, habitsSortBy),
    [apps, usageStats, config, habitsSortBy],
  );

  type PhonePasswordModal =
    | null
    | {type: 'set'}
    | {type: 'change'}
    | {type: 'remove_password'}
    | {type: 'unhide'; app: AndroidApp; step: 'password' | 'confirm'};

  const [phonePasswordModal, setPhonePasswordModal] = useState<PhonePasswordModal>(null);
  const [phoneCurrentPwd, setPhoneCurrentPwd] = useState('');
  const [phoneNewPwd, setPhoneNewPwd] = useState('');
  const [phoneConfirmPwd, setPhoneConfirmPwd] = useState('');
  const [phonePasswordError, setPhonePasswordError] = useState('');

  const closePhonePasswordModal = () => {
    setPhonePasswordModal(null);
    setPhoneCurrentPwd('');
    setPhoneNewPwd('');
    setPhoneConfirmPwd('');
    setPhonePasswordError('');
  };

  const guardWeakeningAction = (label: string, onConfirm: () => void) => {
    if (!config.impulseShieldSeconds || config.impulseShieldSeconds <= 0) {
      onConfirm();
      return;
    }
    setImpulseShieldPrompt({
      label,
      secondsLeft: config.impulseShieldSeconds,
      onConfirm,
    });
  };

  const openStatsFromHome = () => {
    setSettingsTab('habits');
    requestOpenSettings();
  };

  const requestOpenSettings = () => {
    setLockScreenOpen(false);
    setLaunchedApp(null);
    setPendingLaunchApp(null);
    setCooldownApp(null);
    setActionMenuApp(null);
    setAppInfoApp(null);
    setUninstallConfirmApp(null);
    setOpenGroupId(null);
    setFolderMenuGroup(null);
    setRenamingApp(null);

    if (hasHiddenPassword && config.lockAllSettingsWithPassword) {
      setSettingsUnlockInput('');
      setSettingsUnlockError('');
      setSettingsUnlockPromptOpen(true);
      return;
    }
    setSettingsOpen(true);
  };

  const handleSettingsUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidateHash = await hashPasswordWithSalt(
      settingsUnlockInput,
      config.settingsLockSalt,
    );
    if (candidateHash !== config.settingsLockHash) {
      setSettingsUnlockError('Incorrect password');
      return;
    }
    setSettingsUnlockPromptOpen(false);
    setSettingsUnlockInput('');
    setSettingsUnlockError('');
    setSettingsOpen(true);
  };

  useEffect(() => {
    if (!settingsOpen) {
      closePhonePasswordModal();
      setImpulseShieldPrompt(null);
    }
  }, [settingsOpen]);

  // Impulse shield countdown inside settings
  useEffect(() => {
    if (!impulseShieldPrompt || impulseShieldPrompt.secondsLeft <= 0) return;
    const t = window.setTimeout(() => {
      setImpulseShieldPrompt((curr) =>
        curr ? {...curr, secondsLeft: Math.max(0, curr.secondsLeft - 1)} : null,
      );
    }, 1000);
    return () => window.clearTimeout(t);
  }, [impulseShieldPrompt]);

  // Open an app and log its launch + optional intention/budget
  const openAppSession = (
    app: AndroidApp,
    reason?: string,
    budgetMinutes?: number | null,
  ) => {
    const cleanReason = reason?.trim() || '';
    setLaunchedElapsedSec(0);
    setActiveBudgetMinutes(budgetMinutes ?? null);
    setBudgetNoticeDismissed(false);
    setLaunchedApp(app);

    onChangeUsageStats((prev) => {
      const today = getTodayDateKey();
      const baseByApp = prev.dateKey === today ? prev.byApp : {};
      const existing = baseByApp[app.id] ?? {opensToday: 0, secondsToday: 0, lastClosedAt: 0};
      const nextLogs = cleanReason
        ? [
            {
              id: `int_${Date.now().toString(36)}`,
              appId: app.id,
              appName: getDisplayName(app),
              reason: cleanReason,
              budgetMinutes: budgetMinutes ?? null,
              timestamp: Date.now(),
            },
            ...(prev.dateKey === today ? prev.intentionLogs : []),
          ].slice(0, 25)
        : prev.dateKey === today
          ? prev.intentionLogs
          : [];

      return {
        dateKey: today,
        unlocksToday: prev.dateKey === today ? prev.unlocksToday : 1,
        mindfulCancelsToday: prev.dateKey === today ? prev.mindfulCancelsToday : 0,
        byApp: {
          ...baseByApp,
          [app.id]: {
            ...existing,
            opensToday: existing.opensToday + 1,
          },
        },
        intentionLogs: nextLogs,
      };
    });
  };

  const closeLaunchedApp = () => {
    if (launchedApp) {
      const closingId = launchedApp.id;
      const closedAt = Date.now();
      onChangeUsageStats((prev) => {
        const existing = prev.byApp[closingId] ?? {
          opensToday: 1,
          secondsToday: 0,
          lastClosedAt: closedAt,
        };
        return {
          ...prev,
          byApp: {
            ...prev.byApp,
            [closingId]: {
              ...existing,
              lastClosedAt: closedAt,
            },
          },
        };
      });
    }
    setLaunchedApp(null);
    setLaunchedElapsedSec(0);
    setActiveBudgetMinutes(null);
    setBudgetNoticeDismissed(false);
  };

  // Live screen time stopwatch while simulated app is open
  useEffect(() => {
    if (!launchedApp) return;
    const appId = launchedApp.id;
    const timer = window.setInterval(() => {
      setLaunchedElapsedSec((s) => s + 1);
      onChangeUsageStats((prev) => {
        const today = getTodayDateKey();
        const baseByApp = prev.dateKey === today ? prev.byApp : {};
        const existing = baseByApp[appId] ?? {opensToday: 1, secondsToday: 0, lastClosedAt: 0};
        return {
          ...prev,
          dateKey: today,
          byApp: {
            ...baseByApp,
            [appId]: {
              ...existing,
              secondsToday: existing.secondsToday + 1,
              lastClosedAt: Date.now(),
            },
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [launchedApp, onChangeUsageStats]);

  // Mindful Delay countdown timer
  useEffect(() => {
    if (!pendingLaunchApp) return;
    if (!pendingNeedsDelay) {
      setRemainingMs(0);
      return;
    }
    const startedAt = Date.now();
    const duration = delayTotalMs;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const left = Math.max(0, duration - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(timer);
        if (!pendingNeedsIntention) {
          const target = pendingLaunchApp;
          setPendingLaunchApp(null);
          openAppSession(target);
        }
      }
    }, 40);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLaunchApp, pendingNeedsDelay, pendingNeedsIntention, delayTotalMs]);

  useEffect(() => {
    if (!uninstallNotice) return;
    const t = window.setTimeout(() => setUninstallNotice(''), 2600);
    return () => window.clearTimeout(t);
  }, [uninstallNotice]);

  const recordMindfulCancel = () => {
    onChangeUsageStats((prev) => ({
      ...prev,
      mindfulCancelsToday: prev.mindfulCancelsToday + 1,
    }));
  };

  const handlePhonePasswordModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phonePasswordModal) return;
    setPhonePasswordError('');

    if (phonePasswordModal.type === 'set') {
      if (phoneNewPwd.trim().length < 4) {
        setPhonePasswordError('Minimum 4 characters');
        return;
      }
      if (phoneNewPwd !== phoneConfirmPwd) {
        setPhonePasswordError('Passwords do not match');
        return;
      }
      const salt = generateRandomSaltHex();
      const hash = await hashPasswordWithSalt(phoneNewPwd, salt);
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: salt,
        settingsLockHash: hash,
      }));
      closePhonePasswordModal();
      return;
    }

    if (phonePasswordModal.type === 'change') {
      const currentHash = await hashPasswordWithSalt(
        phoneCurrentPwd,
        config.settingsLockSalt,
      );
      if (currentHash !== config.settingsLockHash) {
        setPhonePasswordError('Current password is incorrect');
        return;
      }
      if (phoneNewPwd.trim().length < 4) {
        setPhonePasswordError('Minimum 4 characters');
        return;
      }
      if (phoneNewPwd !== phoneConfirmPwd) {
        setPhonePasswordError('Passwords do not match');
        return;
      }
      const salt = generateRandomSaltHex();
      const hash = await hashPasswordWithSalt(phoneNewPwd, salt);
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: salt,
        settingsLockHash: hash,
      }));
      closePhonePasswordModal();
      return;
    }

    if (phonePasswordModal.type === 'remove_password') {
      const currentHash = await hashPasswordWithSalt(
        phoneCurrentPwd,
        config.settingsLockSalt,
      );
      if (currentHash !== config.settingsLockHash) {
        setPhonePasswordError('Incorrect password');
        return;
      }
      onChangeConfig((prev) => ({
        ...prev,
        settingsLockSalt: '',
        settingsLockHash: '',
        lockAllSettingsWithPassword: false,
      }));
      closePhonePasswordModal();
      return;
    }

    if (phonePasswordModal.type === 'unhide') {
      if (phonePasswordModal.step === 'password') {
        const candidateHash = await hashPasswordWithSalt(
          phoneCurrentPwd,
          config.settingsLockSalt,
        );
        if (candidateHash !== config.settingsLockHash) {
          setPhonePasswordError('Incorrect password');
          return;
        }
        setPhoneCurrentPwd('');
        setPhonePasswordModal({
          type: 'unhide',
          app: phonePasswordModal.app,
          step: 'confirm',
        });
      } else {
        toggleHidden(phonePasswordModal.app.id);
        closePhonePasswordModal();
      }
    }
  };

  const handlePhoneHiddenClick = (app: AndroidApp) => {
    const isCurrentlyHidden = hiddenSet.has(app.id);
    if (!isCurrentlyHidden) {
      toggleHidden(app.id);
      return;
    }
    if (hasHiddenPassword) {
      closePhonePasswordModal();
      setPhonePasswordModal({type: 'unhide', app, step: 'password'});
      return;
    }
    guardWeakeningAction(`Unhide ${getDisplayName(app)}`, () => toggleHidden(app.id));
  };

  const handlePickLockPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readPhotoAsDataUrl(file);
      onChangeConfig((prev) => ({
        ...prev,
        customLockScreenPhoto: dataUrl,
        lockScreenWallpaper: 'custom_photo',
      }));
    } catch {
      // Ignore invalid non-image selections
    }
  };

  // Measure exact 6-row height so 6 rows down x 4 columns across fit cleanly in Grid mode
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [rowHeight, setRowHeight] = useState<number>(82);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = el.clientHeight;
      if (h > 100) {
        setRowHeight(Math.floor(h / 6));
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [effectiveLayoutMode, config.showDailyStatsBanner]);

  useEffect(() => {
    if (effectiveLayoutMode !== 'type_to_open') {
      setHomeSearchQuery('');
    }
  }, [effectiveLayoutMode]);

  // Horizontal swipe state (left-to-right reveals Widget Screen)
  const dragStartRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    lockedHorizontal: boolean;
  } | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const wallpaper = WALLPAPERS[config.wallpaper] ?? WALLPAPERS.pastel_sage;
  const hasCustomLockPhoto =
    config.lockScreenWallpaper === 'custom_photo' && Boolean(config.customLockScreenPhoto);
  const lockImageSrc = hasCustomLockPhoto ? config.customLockScreenPhoto : '';
  const isLightWallpaper = wallpaper.isLight;
  const isLightLock = hasCustomLockPhoto ? false : wallpaper.isLight;

  const activeApps = useMemo(
    () => apps.filter((a) => !uninstalledSimIds.has(a.id)),
    [apps, uninstalledSimIds],
  );
  const appById = useMemo(() => new Map(activeApps.map((a) => [a.id, a])), [activeApps]);
  const hiddenSet = useMemo(() => new Set(config.hiddenAppIds), [config.hiddenAppIds]);
  const frictionSet = useMemo(() => new Set(config.frictionAppIds), [config.frictionAppIds]);

  // Hidden apps & Work-Focus hidden apps are NEVER shown on Home
  const staticApps = useMemo(() => {
    const visibleStaticIds = config.staticAppIds.filter(
      (id) => !hiddenSet.has(id) && !workHiddenSet.has(id) && !uninstalledSimIds.has(id),
    );
    return Array.from({length: 6}, (_, idx) => {
      const id = visibleStaticIds[idx];
      return id ? appById.get(id) ?? null : null;
    });
  }, [config.staticAppIds, hiddenSet, workHiddenSet, uninstalledSimIds, appById]);

  const scrollableApps = useMemo(() => {
    const visibleStaticSet = new Set(
      config.staticAppIds
        .filter((id) => !hiddenSet.has(id) && !workHiddenSet.has(id))
        .slice(0, 6),
    );
    return activeApps
      .filter((app) => {
        if (hiddenSet.has(app.id) || workHiddenSet.has(app.id)) return false;
        if (config.excludeStaticFromScrollGrid && visibleStaticSet.has(app.id)) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        (config.appAliases[a.id]?.trim() || a.name).localeCompare(
          config.appAliases[b.id]?.trim() || b.name,
          undefined,
          {sensitivity: 'base'},
        ),
      );
  }, [
    activeApps,
    hiddenSet,
    workHiddenSet,
    config.staticAppIds,
    config.excludeStaticFromScrollGrid,
    config.appAliases,
  ]);

  const nonHiddenApps = useMemo(
    () =>
      activeApps
        .filter((app) => !hiddenSet.has(app.id))
        .sort((a, b) =>
          (config.appAliases[a.id]?.trim() || a.name).localeCompare(
            config.appAliases[b.id]?.trim() || b.name,
            undefined,
            {sensitivity: 'base'},
          ),
        ),
    [activeApps, hiddenSet, config.appAliases],
  );

  // Icon-mode App Groups: exclude hidden apps & work-focus hidden apps
  const visibleGroups = useMemo(() => {
    const visibleStaticSet = new Set(
      config.staticAppIds
        .filter((id) => !hiddenSet.has(id) && !workHiddenSet.has(id))
        .slice(0, 6),
    );
    return config.appGroups
      .map((group) => {
        const memberApps = group.appIds
          .filter((id) => {
            if (hiddenSet.has(id) || workHiddenSet.has(id)) return false;
            if (config.excludeStaticFromScrollGrid && visibleStaticSet.has(id)) {
              return false;
            }
            return true;
          })
          .map((id) => appById.get(id))
          .filter((a): a is AndroidApp => Boolean(a))
          .sort((a, b) =>
            (config.appAliases[a.id]?.trim() || a.name).localeCompare(
              config.appAliases[b.id]?.trim() || b.name,
              undefined,
              {sensitivity: 'base'},
            ),
          );
        return {group, apps: memberApps};
      })
      .filter((entry) => entry.apps.length > 0);
  }, [
    config.appGroups,
    config.staticAppIds,
    config.excludeStaticFromScrollGrid,
    config.appAliases,
    hiddenSet,
    workHiddenSet,
    appById,
  ]);

  const groupedGridAppIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of visibleGroups) {
      for (const app of entry.apps) {
        ids.add(app.id);
      }
    }
    return ids;
  }, [visibleGroups]);

  const ungroupedGridApps = useMemo(
    () => scrollableApps.filter((app) => !groupedGridAppIdSet.has(app.id)),
    [scrollableApps, groupedGridAppIdSet],
  );

  const normalizedHomeSearch = homeSearchQuery.trim().toLowerCase();
  const searchedTypeToOpenApps = useMemo(() => {
    if (effectiveLayoutMode !== 'type_to_open' || !normalizedHomeSearch) return [];
    return activeApps
      .filter((a) => !hiddenSet.has(a.id) && !workHiddenSet.has(a.id))
      .filter((app) => {
        const display = (config.appAliases[app.id]?.trim() || app.name).toLowerCase();
        return (
          display.includes(normalizedHomeSearch) ||
          app.name.toLowerCase().includes(normalizedHomeSearch) ||
          app.packageName.toLowerCase().includes(normalizedHomeSearch)
        );
      })
      .sort((a, b) =>
        (config.appAliases[a.id]?.trim() || a.name).localeCompare(
          config.appAliases[b.id]?.trim() || b.name,
          undefined,
          {sensitivity: 'base'},
        ),
      );
  }, [
    activeApps,
    hiddenSet,
    workHiddenSet,
    effectiveLayoutMode,
    normalizedHomeSearch,
    config.appAliases,
  ]);

  const openGroupEntry = useMemo(
    () => visibleGroups.find((entry) => entry.group.id === openGroupId) ?? null,
    [visibleGroups, openGroupId],
  );

  const editingGroup = useMemo(
    () => config.appGroups.find((g) => g.id === editingGroupId) ?? null,
    [config.appGroups, editingGroupId],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      settingsOpen ||
      settingsUnlockPromptOpen ||
      launchedApp ||
      pendingLaunchApp ||
      cooldownApp ||
      impulseShieldPrompt ||
      actionMenuApp ||
      renamingApp ||
      folderMenuGroup ||
      appInfoApp ||
      uninstallConfirmApp ||
      openGroupId ||
      lockScreenOpen ||
      widgetPickerOpen
    ) {
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button')) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      lockedHorizontal: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStartRef.current;
    if (!state || !state.active) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;

    if (!state.lockedHorizontal) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        dragStartRef.current = null;
        setDragOffsetPx(0);
        setIsDragging(false);
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.lockedHorizontal = true;
        setIsDragging(true);
      }
    }

    if (state.lockedHorizontal) {
      if (activePage === 'home') {
        setDragOffsetPx(Math.max(0, Math.min(dx, 320)));
      } else {
        setDragOffsetPx(Math.min(0, Math.max(dx, -320)));
      }
    }
  };

  const handlePointerEnd = () => {
    const state = dragStartRef.current;
    if (!state) return;

    if (state.lockedHorizontal) {
      if (activePage === 'home' && dragOffsetPx > 60) {
        setActivePage('widgets');
      } else if (activePage === 'widgets' && dragOffsetPx < -60) {
        setActivePage('home');
      }
    }

    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const longPressTimerRef = useRef<number | null>(null);
  const startLongPress = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    longPressTimerRef.current = window.setTimeout(() => {
      requestOpenSettings();
    }, 550);
  };
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const appLongPressTimerRef = useRef<number | null>(null);
  const appLongPressStartRef = useRef<{x: number; y: number} | null>(null);
  const didAppLongPressRef = useRef(false);

  const cancelAppLongPress = () => {
    if (appLongPressTimerRef.current !== null) {
      window.clearTimeout(appLongPressTimerRef.current);
      appLongPressTimerRef.current = null;
    }
    appLongPressStartRef.current = null;
  };

  const proceedToDelayOrIntention = (app: AndroidApp) => {
    const isStaticApp = staticApps.some((s) => s?.id === app.id);
    const isFrictionApp = frictionSet.has(app.id);
    const needsDelay =
      config.mindfulLaunchDelayEnabled &&
      !(config.exemptStaticFromDelay && isStaticApp);
    const needsIntention = isFrictionApp && config.requireIntentionPrompt;

    if (!needsDelay && !needsIntention) {
      openAppSession(app);
      return;
    }
    setIntentionInput('');
    setIntentionBudgetMin(5);
    setPendingNeedsDelay(needsDelay);
    setPendingNeedsIntention(needsIntention);
    setRemainingMs(needsDelay ? delayTotalMs : 0);
    setPendingLaunchApp(app);
  };

  const requestLaunchApp = (app: AndroidApp) => {
    if (didAppLongPressRef.current) {
      didAppLongPressRef.current = false;
      return;
    }
    setOpenGroupId(null);
    setActionMenuApp(null);

    const isFrictionApp = frictionSet.has(app.id);
    if (isFrictionApp && config.cooldownMinutes > 0) {
      const rec = usageStats.byApp[app.id];
      const lastClosedAt = rec?.lastClosedAt ?? 0;
      if (lastClosedAt > 0) {
        const elapsedMs = Date.now() - lastClosedAt;
        const cooldownMs = config.cooldownMinutes * 60_000;
        if (elapsedMs < cooldownMs) {
          setCooldownApp({
            app,
            minsAgo: Math.max(0, Math.floor(elapsedMs / 60_000)),
            minsLeft: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 60_000)),
          });
          return;
        }
      }
    }

    proceedToDelayOrIntention(app);
  };

  const getAppPressProps = (app: AndroidApp) => ({
    onPointerDown: (e: React.PointerEvent) => {
      didAppLongPressRef.current = false;
      cancelAppLongPress();
      appLongPressStartRef.current = {x: e.clientX, y: e.clientY};
      appLongPressTimerRef.current = window.setTimeout(() => {
        didAppLongPressRef.current = true;
        setOpenGroupId(null);
        setActionMenuApp(app);
      }, 480);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = appLongPressStartRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        cancelAppLongPress();
      }
    },
    onPointerUp: () => {
      cancelAppLongPress();
    },
    onPointerLeave: () => {
      cancelAppLongPress();
    },
    onPointerCancel: () => {
      cancelAppLongPress();
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      cancelAppLongPress();
      setOpenGroupId(null);
      setActionMenuApp(app);
    },
  });

  const folderLongPressTimerRef = useRef<number | null>(null);
  const didFolderLongPressRef = useRef(false);
  const cancelFolderLongPress = () => {
    if (folderLongPressTimerRef.current !== null) {
      window.clearTimeout(folderLongPressTimerRef.current);
      folderLongPressTimerRef.current = null;
    }
  };
  const getFolderPressProps = (group: AppGroup) => ({
    onPointerDown: () => {
      didFolderLongPressRef.current = false;
      cancelFolderLongPress();
      folderLongPressTimerRef.current = window.setTimeout(() => {
        didFolderLongPressRef.current = true;
        setRenamingGroupDraft(group.name);
        setFolderMenuGroup(group);
      }, 480);
    },
    onPointerUp: cancelFolderLongPress,
    onPointerLeave: cancelFolderLongPress,
    onPointerCancel: cancelFolderLongPress,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      cancelFolderLongPress();
      setRenamingGroupDraft(group.name);
      setFolderMenuGroup(group);
    },
  });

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
    setPickingSlotIndex(null);
  };

  const toggleHidden = (appId: string) => {
    onChangeConfig((prev) => {
      const exists = prev.hiddenAppIds.includes(appId);
      const nextHidden = exists
        ? prev.hiddenAppIds.filter((id) => id !== appId)
        : [...prev.hiddenAppIds, appId];
      const nextStatic = exists
        ? prev.staticAppIds
        : prev.staticAppIds.filter((id) => id !== appId);
      return {
        ...prev,
        hiddenAppIds: nextHidden,
        staticAppIds: nextStatic,
      };
    });
  };

  const toggleFrictionApp = (appId: string) => {
    const isCurrentlyFriction = frictionSet.has(appId);
    const apply = () => {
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
    if (isCurrentlyFriction) {
      const targetName = apps.find((a) => a.id === appId)?.name ?? 'this app';
      guardWeakeningAction(`Remove friction from ${targetName}`, apply);
    } else {
      apply();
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

  const moveEnabledWidget = (widgetId: WidgetId, direction: -1 | 1) => {
    onChangeConfig((prev) => {
      const enabledIds = prev.widgets.filter((w) => w.enabled).map((w) => w.id);
      const pos = enabledIds.indexOf(widgetId);
      const targetPos = pos + direction;
      if (pos === -1 || targetPos < 0 || targetPos >= enabledIds.length) return prev;
      const idxA = prev.widgets.findIndex((w) => w.id === enabledIds[pos]);
      const idxB = prev.widgets.findIndex((w) => w.id === enabledIds[targetPos]);
      const next = [...prev.widgets];
      const temp = next[idxA];
      next[idxA] = next[idxB];
      next[idxB] = temp;
      return {...prev, widgets: next};
    });
  };

  const cycleWidgetSize = (widgetId: WidgetId) => {
    const order: WidgetSizePreset[] = ['compact', 'medium', 'tall'];
    onChangeConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => {
        if (w.id !== widgetId) return w;
        const catalogItem = INSTALLED_APP_WIDGETS.find((c) => c.id === widgetId);
        const curr = w.size ?? catalogItem?.defaultSize ?? 'medium';
        const nextSize = order[(order.indexOf(curr) + 1) % order.length];
        return {...w, size: nextSize};
      }),
    }));
  };

  const activeAppWidgets = useMemo(
    () =>
      config.widgets
        .filter((w) => w.enabled)
        .map((w) => {
          const catalog = INSTALLED_APP_WIDGETS.find((c) => c.id === w.id);
          if (!catalog) return null;
          return {
            ...catalog,
            size: (w.size ?? catalog.defaultSize) as WidgetSizePreset,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [config.widgets],
  );

  const setLayoutMode = (mode: LauncherLayoutMode) => {
    setOpenGroupId(null);
    onChangeConfig((prev) => ({...prev, layoutMode: mode}));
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
    setEditingGroupId(id);
  };

  const renameGroup = (groupId: string, rawName: string) => {
    const cleanName = rawName.replace(/[\r\n<>]/g, '').trim().slice(0, 30);
    if (!cleanName) return;
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: prev.appGroups.map((g) =>
        g.id === groupId ? {...g, name: cleanName} : g,
      ),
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
  };

  const deleteGroup = (groupId: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      appGroups: prev.appGroups.filter((g) => g.id !== groupId),
    }));
    if (editingGroupId === groupId) setEditingGroupId(null);
    if (openGroupId === groupId) setOpenGroupId(null);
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

  const filteredSettingsApps = useMemo(() => {
    const q = hiddenSearch.trim().toLowerCase();
    if (!q) return activeApps;
    return activeApps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q),
    );
  }, [activeApps, hiddenSearch]);

  const urgentSet = useMemo(
    () => new Set(config.digestUrgentAppIds),
    [config.digestUrgentAppIds],
  );
  const visibleDigestItems = useMemo(
    () => digestItems.filter((item) => !urgentSet.has(item.appId)),
    [digestItems, urgentSet],
  );

  const simulateCalmAlert = () => {
    const sample = SIM_SAMPLE_ALERTS[simAlertCursorRef.current % SIM_SAMPLE_ALERTS.length];
    simAlertCursorRef.current += 1;
    if (urgentSet.has(sample.appId)) {
      setUninstallNotice(`${sample.appName} is urgent and delivered normally.`);
      return;
    }
    setDigestItems((prev) => [
      {
        id: `dig_${Date.now().toString(36)}`,
        appId: sample.appId,
        appName: sample.appName,
        summary: sample.summary,
        timeAgo: 'Just now',
      },
      ...prev,
    ]);
  };

  const now = new Date();
  const timeText = now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', hour12: false});
  const dateText = now.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});

  const baseTranslatePct = activePage === 'widgets' ? 0 : -50;
  const textTone = isLightWallpaper && activePage === 'home' ? 'text-slate-900' : 'text-white';
  const mutedTone = isLightWallpaper && activePage === 'home' ? 'text-slate-700' : 'text-white/75';
  const dividerColor =
    isLightWallpaper && activePage === 'home' ? 'border-slate-900/15' : 'border-white/15';
  const rowDivideColor =
    isLightWallpaper && activePage === 'home' ? 'divide-slate-900/15' : 'divide-white/15';
  const homeHoverTone = isLightWallpaper ? 'hover:bg-slate-900/8' : 'hover:bg-white/10';
  const fullDateText = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const formatTimerClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const isBudgetReached =
    activeBudgetMinutes != null && launchedElapsedSec >= activeBudgetMinutes * 60;

  return (
    <div className="flex flex-col items-center select-none">
      {/* Row 1: Screen Mode & Settings */}
      <div className="flex items-center justify-between gap-2 w-full max-w-[356px] mb-2 px-1">
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              closeLaunchedApp();
              setPendingLaunchApp(null);
              setCooldownApp(null);
              setActionMenuApp(null);
              setAppInfoApp(null);
              setUninstallConfirmApp(null);
              setOpenGroupId(null);
              setLockScreenOpen(true);
            }}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              lockScreenOpen && !settingsOpen
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lock
          </button>
          <button
            type="button"
            onClick={() => {
              setLockScreenOpen(false);
              setSettingsOpen(false);
              closeLaunchedApp();
              setPendingLaunchApp(null);
              setCooldownApp(null);
              setActionMenuApp(null);
              setAppInfoApp(null);
              setUninstallConfirmApp(null);
              setOpenGroupId(null);
              setActivePage('widgets');
            }}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              !lockScreenOpen && activePage === 'widgets' && !settingsOpen
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Widgets
          </button>
          <button
            type="button"
            onClick={() => {
              setLockScreenOpen(false);
              setSettingsOpen(false);
              closeLaunchedApp();
              setPendingLaunchApp(null);
              setCooldownApp(null);
              setActionMenuApp(null);
              setAppInfoApp(null);
              setUninstallConfirmApp(null);
              setOpenGroupId(null);
              setActivePage('home');
            }}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              !lockScreenOpen && activePage === 'home' && !settingsOpen
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Home
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (settingsOpen) {
              setSettingsOpen(false);
            } else {
              requestOpenSettings();
            }
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            settingsOpen
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          {settingsOpen ? 'Close Settings' : 'Settings'}
        </button>
      </div>

      {/* Row 2: 3-Way Home Layout View Switcher (Icons / Names Only / Type to Open) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/80 rounded-lg w-full max-w-[356px] mb-2">
        <button
          type="button"
          onClick={() => setLayoutMode('grid_icons')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            config.layoutMode === 'grid_icons'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Icons (6×4)
        </button>
        <button
          type="button"
          onClick={() => setLayoutMode('text_only')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            config.layoutMode === 'text_only'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Names Only
        </button>
        <button
          type="button"
          onClick={() => setLayoutMode('type_to_open')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            config.layoutMode === 'type_to_open'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Type to Open
        </button>
      </div>

      {/* Row 3: Quick Schedule Preview & Greyscale Toggle */}
      <div className="flex items-center justify-between gap-2 w-full max-w-[356px] mb-3 px-0.5">
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-lg">
          {(
            [
              {id: 'auto', label: 'Auto'},
              {id: 'work', label: 'Work'},
              {id: 'wind_down', label: 'Wind-Down'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSchedulePreview(item.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                schedulePreview === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={effectiveGrayscale}
          onClick={() =>
            onChangeConfig((prev) => ({
              ...prev,
              grayscaleMode: !prev.grayscaleMode,
            }))
          }
          className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            effectiveGrayscale
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          Greyscale {effectiveGrayscale ? 'On' : 'Off'}
        </button>
      </div>

      {/* Realistic Android Hardware Bezel */}
      <div className="relative w-[356px] h-[724px] rounded-[46px] bg-slate-900 p-[11px] shadow-2xl shadow-slate-900/20 ring-1 ring-slate-800">
        {/* Camera Punch Hole */}
        <div className="pointer-events-none absolute top-[21px] left-1/2 -translate-x-1/2 z-50 w-3.5 h-3.5 rounded-full bg-slate-950 ring-1 ring-slate-800" />

        {/* Inner Screen (applies Greyscale filter across entire launcher when enabled or in Wind-Down) */}
        <div
          className={`relative w-full h-full rounded-[36px] overflow-hidden bg-slate-950 flex flex-col transition-[filter] duration-200 ${
            effectiveGrayscale ? 'grayscale' : ''
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {/* Solid Pastel Home Wallpaper Layer */}
          <div
            className="absolute inset-0 pointer-events-none transition-colors duration-200"
            style={{backgroundColor: wallpaper.swatch}}
          />

          {/* Contrast Scrim for Widget Screen only */}
          {activePage === 'widgets' && !lockScreenOpen && (
            <div className="absolute inset-0 pointer-events-none transition-colors duration-200 bg-slate-950/55 backdrop-blur-[2px]" />
          )}

          {/* Android Status Bar */}
          <div
            className={`relative z-30 flex items-center justify-between px-6 pt-3 pb-1.5 text-[11px] font-medium tabular-nums ${
              settingsOpen || launchedApp || appInfoApp
                ? 'text-slate-900'
                : lockScreenOpen
                  ? isLightLock
                    ? 'text-slate-900'
                    : 'text-white'
                  : textTone
            }`}
          >
            <span>{timeText}</span>
            <div className="flex items-center gap-1.5">
              <Signal className="w-3 h-3" />
              <Wifi className="w-3 h-3" />
              <BatteryCharging className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 2-Screen Horizontal Pager Viewport (Page 0 = Widget Screen, Page 1 = Home Screen) */}
          <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
            <div
              className={`flex w-[200%] h-full ${
                isDragging ? '' : 'transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
              }`}
              style={{
                transform: `translateX(calc(${baseTranslatePct}% + ${dragOffsetPx}px))`,
              }}
            >
              {/* PAGE 0 (LEFT): WIDGET SCREEN & CALM DIGEST */}
              <div className="w-1/2 h-full flex flex-col px-4 pt-2 pb-3 overflow-y-auto launcher-scroll">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white tracking-tight">
                      App Widgets
                    </h2>
                    <p className="text-[11px] text-white/65">
                      Hosted from your installed apps
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeAppWidgets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditingWidgets((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          editingWidgets
                            ? 'bg-white text-slate-900'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                        }`}
                      >
                        {editingWidgets ? 'Done' : 'Edit'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWidgets(false);
                        setActivePage('home');
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors"
                    >
                      Home
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3 pb-3">
                  {/* CALM NOTIFICATION DIGEST CARD */}
                  {config.calmDigestEnabled && (
                    <div className="rounded-2xl bg-white/14 backdrop-blur-md p-3.5 text-white border border-white/15">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BellOff className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          <span className="text-xs font-semibold truncate">
                            Calm Digest ({visibleDigestItems.length})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={simulateCalmAlert}
                            className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-medium"
                          >
                            + Alert
                          </button>
                          {visibleDigestItems.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDigestItems([])}
                              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-medium"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {visibleDigestItems.length === 0 ? (
                        <p className="text-[11px] text-white/70">
                          Zero quiet alerts held. {config.digestUrgentAppIds.length} urgent apps allowed through immediately.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {visibleDigestItems.slice(0, 4).map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start justify-between gap-2 bg-black/20 rounded-xl px-2.5 py-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold text-white/95 truncate">
                                    {item.appName}
                                  </span>
                                  <span className="text-[10px] text-white/55 shrink-0">
                                    {item.timeAgo}
                                  </span>
                                </div>
                                <div className="text-[11px] text-white/75 truncate mt-0.5">
                                  {item.summary}
                                </div>
                              </div>
                              <button
                                type="button"
                                aria-label={`Dismiss ${item.appName} alert`}
                                onClick={() =>
                                  setDigestItems((prev) => prev.filter((x) => x.id !== item.id))
                                }
                                className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center text-white/60 shrink-0"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeAppWidgets.length === 0 && (
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-5 text-center text-white/80 text-xs">
                      No app widgets added yet. Tap Add App Widget below to choose widgets from your installed apps.
                    </div>
                  )}

                  {activeAppWidgets.map((item, widgetIdx) => {
                    const sourceApp = appById.get(item.appId);
                    const minH =
                      item.size === 'compact'
                        ? 'min-h-[84px]'
                        : item.size === 'tall'
                          ? 'min-h-[168px]'
                          : 'min-h-[116px]';
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl bg-white/12 backdrop-blur-md p-3.5 text-white border border-white/10 flex flex-col justify-between ${minH}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            {sourceApp && (
                              <AppIconGlyph
                                iconKey={sourceApp.iconKey}
                                accentColor={sourceApp.accentColor}
                                surfaceColor={sourceApp.surfaceColor}
                                size="xs"
                              />
                            )}
                            <span className="text-[11px] font-medium text-white/85 truncate">
                              {sourceApp ? getDisplayName(sourceApp) : 'App'} · {item.widgetName}
                            </span>
                          </div>
                          {editingWidgets ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => cycleWidgetSize(item.id)}
                                className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-medium capitalize"
                                title="Cycle widget height"
                              >
                                {item.size}
                              </button>
                              <button
                                type="button"
                                disabled={widgetIdx === 0}
                                onClick={() => moveEnabledWidget(item.id, -1)}
                                aria-label="Move widget up"
                                className="w-6 h-6 rounded-full hover:bg-white/15 disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={widgetIdx === activeAppWidgets.length - 1}
                                onClick={() => moveEnabledWidget(item.id, 1)}
                                aria-label="Move widget down"
                                className="w-6 h-6 rounded-full hover:bg-white/15 disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleWidget(item.id)}
                                aria-label={`Remove ${item.widgetName} widget`}
                                className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleWidget(item.id)}
                              aria-label={`Remove ${item.widgetName} widget`}
                              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {item.id === 'weather_forecast' && (
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-2xl font-semibold tabular-nums leading-none">
                                19°C
                              </div>
                              <div className="text-[11px] text-white/75 mt-1">
                                Mostly Clear · H:22° L:13°
                              </div>
                            </div>
                            <CloudSun className="w-7 h-7 text-amber-300 shrink-0" />
                          </div>
                        )}

                        {item.id === 'calendar_agenda' && (
                          <div className="space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-white/90 truncate pr-2">
                                <CalendarIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                <span className="truncate">Design review</span>
                              </span>
                              <span className="text-white/60 tabular-nums shrink-0">14:30</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-white/90 truncate pr-2">
                                <CalendarIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                <span className="truncate">Gym session</span>
                              </span>
                              <span className="text-white/60 tabular-nums shrink-0">18:00</span>
                            </div>
                          </div>
                        )}

                        {item.id === 'spotify_player' && (
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {TRACKS[trackIndex].title}
                              </div>
                              <div className="text-[11px] text-white/70 truncate">
                                {TRACKS[trackIndex].artist}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setIsPlaying((p) => !p)}
                                aria-label={isPlaying ? 'Pause' : 'Play'}
                                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                              >
                                {isPlaying ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 ml-0.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setTrackIndex((i) => (i + 1) % TRACKS.length)}
                                aria-label="Next track"
                                className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
                              >
                                <SkipForward className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {item.id === 'keep_note' && (
                          <div className="flex items-start gap-2 text-xs text-white/85">
                            <StickyNote className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                            <div className="leading-relaxed">
                              Pick up groceries after 5 PM · Check flight confirmation
                            </div>
                          </div>
                        )}

                        {item.id === 'tasks_list' && (
                          <div className="space-y-1.5 text-xs text-white/90">
                            <div className="flex items-center gap-2">
                              <CheckSquare className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                              <span className="truncate">Send weekly update</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <CheckSquare className="w-3.5 h-3.5 text-white/50 shrink-0" />
                              <span className="truncate">Book dentist checkup</span>
                            </div>
                          </div>
                        )}

                        {item.id === 'clock_world' && (
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-2xl font-semibold tabular-nums leading-none">
                                {timeText}
                              </div>
                              <div className="text-[11px] text-white/75 mt-1">
                                {dateText} · Alarm 07:00
                              </div>
                            </div>
                            <Clock className="w-6 h-6 text-sky-300 shrink-0" />
                          </div>
                        )}

                        {item.id === 'fitness_rings' && (
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-lg font-semibold tabular-nums leading-none">
                                6,420 steps
                              </div>
                              <div className="text-[11px] text-white/75 mt-1">
                                42 active min today
                              </div>
                            </div>
                            <Activity className="w-6 h-6 text-emerald-300 shrink-0" />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setWidgetPickerOpen(true)}
                    className="w-full py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add App Widget
                  </button>
                </div>
              </div>

              {/* PAGE 1 (RIGHT / DEFAULT): SINGLE HOME SCREEN */}
              <div
                className="w-1/2 h-full flex flex-col px-2.5 pt-1 pb-2"
                onPointerDown={startLongPress}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
              >
                {/* Compact Home Top Strip */}
                <div className="flex items-center justify-between px-2 py-1 shrink-0 gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setActivePage('widgets')}
                      className={`flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-100 opacity-90 ${textTone}`}
                      title="Swipe right or click to open Widgets"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 opacity-70" />
                      <span>{dateText}</span>
                      {scheduleState.isWindDownActive && (
                        <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] opacity-75">
                          · <Moon className="w-2.5 h-2.5" /> Wind-Down
                        </span>
                      )}
                      {scheduleState.isWorkHoursActive && (
                        <span className="ml-1 text-[10px] opacity-75">
                          · Work Focus
                        </span>
                      )}
                    </button>

                    {config.showDailyStatsBanner && (
                      <button
                        type="button"
                        onClick={openStatsFromHome}
                        className={`flex items-center gap-1.5 text-[10.5px] tabular-nums mt-0.5 opacity-75 hover:opacity-100 transition-opacity ${textTone}`}
                        title="Tap to inspect today's screen time & opens"
                      >
                        <BarChart3 className="w-3 h-3 opacity-75" />
                        <span>
                          {usageStats.unlocksToday} unlocks · {formatDurationCompact(usageTotals.totalSeconds)} today
                        </span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={requestOpenSettings}
                    aria-label="Open Launcher Settings"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                      isLightWallpaper
                        ? 'hover:bg-slate-900/10 text-slate-800'
                        : 'hover:bg-white/15 text-white/85'
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>

                {effectiveLayoutMode === 'type_to_open' && (
                  <div className="px-1.5 pb-1.5 shrink-0">
                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-colors ${
                        isLightWallpaper
                          ? 'bg-slate-900/7 border-slate-900/12 text-slate-900'
                          : 'bg-white/12 border-white/15 text-white'
                      }`}
                    >
                      <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTone}`} />
                      <input
                        type="text"
                        value={homeSearchQuery}
                        onChange={(e) => setHomeSearchQuery(e.target.value)}
                        placeholder="Type app name to open..."
                        className={`flex-1 min-w-0 bg-transparent text-xs focus:outline-none ${
                          isLightWallpaper
                            ? 'placeholder:text-slate-600/70'
                            : 'placeholder:text-white/55'
                        }`}
                      />
                      {homeSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setHomeSearchQuery('')}
                          aria-label="Clear search"
                          className="p-0.5 rounded-full hover:bg-black/10"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {effectiveLayoutMode === 'grid_icons' ? (
                  /* MODE 1: 6x4 ICON GRID (6 STATIC LEFT + 3 SCROLLABLE RIGHT) */
                  <div ref={gridContainerRef} className="flex-1 min-h-0 flex">
                    {/* LEFT COLUMN (1/4 width): 6 STATIC APPS (NEVER SCROLLS) */}
                    <div
                      className={`w-1/4 shrink-0 h-full grid grid-rows-6 border-r ${dividerColor} pr-1`}
                    >
                      {staticApps.map((app, slotIdx) => (
                        <div
                          key={`static-${slotIdx}`}
                          style={{height: `${rowHeight}px`}}
                          className="flex items-center justify-center"
                        >
                          {app ? (
                            <button
                              type="button"
                              onClick={() => requestLaunchApp(app)}
                              {...getAppPressProps(app)}
                              className={`w-full h-full flex flex-col items-center justify-center gap-1 rounded-xl ${homeHoverTone} active:scale-95 transition-all px-0.5`}
                            >
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="md"
                              />
                              {config.showAppLabels && (
                                <span
                                  className={`text-[10px] leading-tight font-medium truncate max-w-[68px] ${textTone}`}
                                >
                                  {getDisplayName(app)}
                                </span>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab('static');
                                requestOpenSettings();
                              }}
                              className={`w-11 h-11 rounded-[14px] border border-dashed ${dividerColor} flex items-center justify-center text-[10px] ${mutedTone}`}
                            >
                              +{slotIdx + 1}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* RIGHT 3 COLUMNS (3/4 width): SCROLLABLE GRID (6 ROWS VISIBLE AT ONCE) */}
                    <div className="w-3/4 h-full overflow-y-auto launcher-scroll pl-1">
                      <div
                        className="grid grid-cols-3"
                        style={{gridAutoRows: `${rowHeight}px`}}
                      >
                        {visibleGroups.map(({group, apps: memberApps}) => (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => {
                              if (didFolderLongPressRef.current) {
                                didFolderLongPressRef.current = false;
                                return;
                              }
                              setOpenGroupId(group.id);
                            }}
                            {...getFolderPressProps(group)}
                            className={`w-full h-full flex flex-col items-center justify-center gap-1 rounded-xl ${homeHoverTone} active:scale-95 transition-all px-0.5`}
                          >
                            <div
                              className={`w-11 h-11 rounded-[14px] p-1 grid grid-cols-2 grid-rows-2 gap-[2px] place-items-center backdrop-blur-md border shadow-sm shrink-0 ${
                                isLightWallpaper
                                  ? 'bg-slate-900/12 border-slate-900/15'
                                  : 'bg-white/20 border-white/25'
                              }`}
                            >
                              {memberApps.slice(0, 4).map((member) => (
                                <AppIconGlyph
                                  key={member.id}
                                  iconKey={member.iconKey}
                                  accentColor={member.accentColor}
                                  surfaceColor={member.surfaceColor}
                                  size="xs"
                                />
                              ))}
                            </div>
                            {config.showAppLabels && (
                              <span
                                className={`text-[10px] leading-tight font-medium truncate max-w-[68px] ${textTone}`}
                              >
                                {group.name}
                              </span>
                            )}
                          </button>
                        ))}

                        {ungroupedGridApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => requestLaunchApp(app)}
                            {...getAppPressProps(app)}
                            className={`w-full h-full flex flex-col items-center justify-center gap-1 rounded-xl ${homeHoverTone} active:scale-95 transition-all px-0.5`}
                          >
                            <AppIconGlyph
                              iconKey={app.iconKey}
                              accentColor={app.accentColor}
                              surfaceColor={app.surfaceColor}
                              size="md"
                            />
                            {config.showAppLabels && (
                              <span
                                className={`text-[10px] leading-tight font-medium truncate max-w-[68px] ${textTone}`}
                              >
                                {getDisplayName(app)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>

                      {visibleGroups.length === 0 && ungroupedGridApps.length === 0 && (
                        <div className={`h-full flex items-center justify-center text-center px-4 text-xs ${mutedTone}`}>
                          All remaining apps are hidden right now.
                        </div>
                      )}
                    </div>
                  </div>
                ) : effectiveLayoutMode === 'text_only' ? (
                  /* MODE 2: NAMES-ONLY VIEW (UNIFIED STRAIGHT HAIRLINE LIST WITH 6 STATIC AT BOTTOM) */
                  <div className="flex-1 min-h-0 flex flex-col px-2">
                    <div className="flex-1 min-h-0 overflow-y-auto launcher-scroll">
                      <div className={`divide-y ${rowDivideColor}`}>
                        {scrollableApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => requestLaunchApp(app)}
                            {...getAppPressProps(app)}
                            className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left ${homeHoverTone} active:scale-[0.99] transition-all ${textTone}`}
                          >
                            <span className="text-[15px] font-medium tracking-tight truncate">
                              {getDisplayName(app)}
                            </span>
                          </button>
                        ))}
                      </div>

                      {scrollableApps.length === 0 && (
                        <div className={`h-full flex items-center justify-center text-center px-4 text-xs ${mutedTone}`}>
                          All remaining apps are hidden right now.
                        </div>
                      )}
                    </div>

                    <div className={`shrink-0 border-t ${dividerColor}`}>
                      <div className={`divide-y ${rowDivideColor}`}>
                        {staticApps.map((app, slotIdx) =>
                          app ? (
                            <button
                              key={`text-static-${slotIdx}`}
                              type="button"
                              onClick={() => requestLaunchApp(app)}
                              {...getAppPressProps(app)}
                              className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left ${homeHoverTone} active:scale-[0.99] transition-all ${textTone}`}
                            >
                              <span className="text-[15px] font-medium tracking-tight truncate">
                                {getDisplayName(app)}
                              </span>
                            </button>
                          ) : (
                            <button
                              key={`text-static-${slotIdx}`}
                              type="button"
                              onClick={() => {
                                setSettingsTab('static');
                                requestOpenSettings();
                              }}
                              className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left ${homeHoverTone} transition-all ${mutedTone}`}
                            >
                              <span className="text-[15px] font-medium tracking-tight truncate opacity-60">
                                Unassigned slot {slotIdx + 1}
                              </span>
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* MODE 3: TYPE TO OPEN (ALL APPS HIDDEN UNTIL USER TYPES) */
                  <div className="flex-1 min-h-0 flex flex-col px-2">
                    <div className="flex-1 min-h-0 overflow-y-auto launcher-scroll">
                      {!normalizedHomeSearch ? (
                        <div className={`h-full flex flex-col items-center justify-center text-center px-6 ${mutedTone}`}>
                          <Search className="w-5 h-5 opacity-45 mb-2" />
                          <div className={`text-xs font-medium ${textTone} opacity-85`}>
                            Type to open any app
                          </div>
                          <p className="text-[11px] mt-1 leading-relaxed opacity-75">
                            {activeApps.filter((a) => !hiddenSet.has(a.id) && !workHiddenSet.has(a.id)).length} apps hidden from browsing to prevent autopilot launches.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className={`divide-y ${rowDivideColor}`}>
                            {searchedTypeToOpenApps.map((app) => (
                              <button
                                key={app.id}
                                type="button"
                                onClick={() => {
                                  requestLaunchApp(app);
                                  setHomeSearchQuery('');
                                }}
                                {...getAppPressProps(app)}
                                className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 text-left ${homeHoverTone} active:scale-[0.99] transition-all ${textTone}`}
                              >
                                <span className="text-[15px] font-medium tracking-tight truncate">
                                  {getDisplayName(app)}
                                </span>
                              </button>
                            ))}
                          </div>
                          {searchedTypeToOpenApps.length === 0 && (
                            <div className={`h-full flex items-center justify-center text-center px-4 text-xs ${mutedTone}`}>
                              No visible apps match &ldquo;{homeSearchQuery}&rdquo;.
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Page Indicator + Android Gesture Pill */}
          <div className="relative z-30 flex flex-col items-center pb-2 pt-1 shrink-0">
            <div className="flex items-center gap-2 mb-1.5">
              <button
                type="button"
                aria-label="Widget screen indicator"
                onClick={() => setActivePage('widgets')}
                className={`h-1.5 rounded-full transition-all ${
                  activePage === 'widgets'
                    ? 'w-4 bg-white'
                    : isLightWallpaper
                      ? 'w-1.5 bg-slate-800/35'
                      : 'w-1.5 bg-white/40'
                }`}
              />
              <button
                type="button"
                aria-label="Home screen indicator"
                onClick={() => setActivePage('home')}
                className={`h-1.5 rounded-full transition-all ${
                  activePage === 'home'
                    ? isLightWallpaper
                      ? 'w-4 bg-slate-900'
                      : 'w-4 bg-white'
                    : 'w-1.5 bg-white/40'
                }`}
              />
            </div>
            <button
              type="button"
              aria-label="Home gesture bar"
              onClick={() => {
                closeLaunchedApp();
                setPendingLaunchApp(null);
                setCooldownApp(null);
                setActionMenuApp(null);
                setAppInfoApp(null);
                setUninstallConfirmApp(null);
                setOpenGroupId(null);
                setSettingsOpen(false);
                setActivePage('home');
              }}
              className={`w-24 h-1 rounded-full transition-colors ${
                settingsOpen || launchedApp || appInfoApp
                  ? 'bg-slate-400'
                  : isLightWallpaper && activePage === 'home'
                    ? 'bg-slate-900/60'
                    : 'bg-white/75'
              }`}
            />
          </div>

          {/* OPEN GROUP FOLDER OVERLAY (ICON MODE) */}
          {openGroupEntry && !settingsOpen && !launchedApp && (
            <div
              className="absolute inset-0 z-30 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-5"
              onClick={() => setOpenGroupId(null)}
            >
              <div
                className="w-full max-w-[292px] rounded-[28px] bg-slate-900/92 border border-white/15 p-4 text-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold truncate">
                      {openGroupEntry.group.name}
                    </h3>
                    <p className="text-[11px] text-white/60 tabular-nums">
                      {openGroupEntry.apps.length} apps
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenGroupId(null)}
                    aria-label="Close folder"
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                  >
                    <X className="w-3.5 h-3.5 text-white" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-y-3 gap-x-1 max-h-[320px] overflow-y-auto launcher-scroll py-1">
                  {openGroupEntry.apps.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => requestLaunchApp(app)}
                      {...getAppPressProps(app)}
                      className="flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-xl hover:bg-white/10 active:scale-95 transition-all"
                    >
                      <AppIconGlyph
                        iconKey={app.iconKey}
                        accentColor={app.accentColor}
                        surfaceColor={app.surfaceColor}
                        size="md"
                      />
                      <span className="text-[10px] leading-tight font-medium truncate max-w-[74px] text-white/95">
                        {getDisplayName(app)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* IN-PHONE LAUNCHER SETTINGS OVERLAY */}
          {settingsOpen && (
            <div className="absolute inset-0 top-8 z-30 bg-slate-50 text-slate-900 flex flex-col rounded-t-[28px] shadow-xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickingSlotIndex(null);
                      setEditingGroupId(null);
                      setSettingsOpen(false);
                    }}
                    className="w-8 h-8 rounded-full hover:bg-slate-200/70 flex items-center justify-center"
                    aria-label="Close Settings"
                  >
                    <ArrowLeft className="w-4 h-4 text-slate-700" />
                  </button>
                  <span className="text-sm font-semibold">Launcher Settings</span>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {config.hiddenAppIds.length} hidden
                </span>
              </div>

              {/* Settings Sub-Tabs (5 tabs including Habits) */}
              <div className="grid grid-cols-5 gap-0.5 p-1 mx-2.5 mt-2.5 bg-slate-200/75 rounded-xl shrink-0">
                {(
                  [
                    {id: 'static', label: 'Static 6'},
                    {id: 'groups', label: 'Groups'},
                    {id: 'hidden', label: 'Hidden'},
                    {id: 'habits', label: 'Habits'},
                    {id: 'display', label: 'Display'},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSettingsTab(tab.id)}
                    className={`py-1.5 text-[10.5px] font-medium rounded-lg transition-colors whitespace-nowrap ${
                      settingsTab === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Settings Body */}
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2 pb-10">
                {settingsTab === 'static' && (
                  <>
                    <p className="text-[11px] text-slate-500 mb-2">
                      {effectiveLayoutMode === 'grid_icons'
                        ? 'Choose and order the 6 static apps pinned in your left column.'
                        : 'Choose and order the 6 static apps pinned at the bottom of your screen.'}
                    </p>
                    {Array.from({length: 6}, (_, idx) => {
                      const app = staticApps[idx];
                      return (
                        <div
                          key={`phone-slot-${idx}`}
                          className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-2.5 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => setPickingSlotIndex(idx)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                          >
                            <span className="text-[11px] font-mono text-slate-400 w-4 shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            {app ? (
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-dashed border-slate-300" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {app ? getDisplayName(app) : 'Choose app'}
                              </div>
                              <div className="text-[10px] text-slate-500">Tap to change</div>
                            </div>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveStaticSlot(idx, idx - 1)}
                              aria-label="Move slot up"
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === 5}
                              onClick={() => moveStaticSlot(idx, idx + 1)}
                              aria-label="Move slot down"
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}

                {settingsTab === 'groups' && (
                  <>
                    <p className="text-[11px] text-slate-500 mb-2">
                      Group apps into folders in Icon Mode. Names-Only & Type-to-Open keep apps ungrouped.
                    </p>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        createGroup(newGroupName);
                      }}
                      className="flex items-center gap-1.5 mb-2.5"
                    >
                      <input
                        type="text"
                        maxLength={30}
                        value={newGroupName}
                        onChange={(e) =>
                          setNewGroupName(e.target.value.replace(/[\r\n<>]/g, ''))
                        }
                        placeholder="New group name..."
                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={!newGroupName.trim()}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-xl bg-slate-900 text-white disabled:opacity-40 hover:bg-slate-800 transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </form>

                    {config.appGroups.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 text-center text-xs text-slate-500">
                        No groups yet. Create a folder above to group icons on your Home screen.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {config.appGroups.map((group) => {
                          const visibleMembers = group.appIds.filter(
                            (id) => !hiddenSet.has(id) && appById.has(id),
                          );
                          return (
                            <div
                              key={group.id}
                              className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2.5"
                            >
                              <button
                                type="button"
                                onClick={() => setEditingGroupId(group.id)}
                                className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                              >
                                <div className="w-9 h-9 rounded-[11px] bg-slate-100 border border-slate-200 p-0.5 grid grid-cols-2 grid-rows-2 gap-[2px] place-items-center shrink-0">
                                  {visibleMembers.slice(0, 4).map((id) => {
                                    const app = appById.get(id);
                                    if (!app) return null;
                                    return (
                                      <AppIconGlyph
                                        key={id}
                                        iconKey={app.iconKey}
                                        accentColor={app.accentColor}
                                        surfaceColor={app.surfaceColor}
                                        size="xs"
                                      />
                                    );
                                  })}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {group.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 tabular-nums">
                                    {visibleMembers.length} apps · Tap to edit
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteGroup(group.id)}
                                aria-label={`Delete group ${group.name}`}
                                className="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {settingsTab === 'hidden' && (
                  <>
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-700 flex items-center gap-1.5 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span className="truncate">
                          {hasHiddenPassword ? 'Password on unhiding' : 'Unhide unlocked'}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!hasHiddenPassword ? (
                          <button
                            type="button"
                            onClick={() => {
                              closePhonePasswordModal();
                              setPhonePasswordModal({type: 'set'});
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-900 text-white"
                          >
                            Set Password
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                closePhonePasswordModal();
                                setPhonePasswordModal({type: 'change'});
                              }}
                              className="px-2 py-1 text-[10px] font-medium rounded-lg border border-slate-200 text-slate-700"
                            >
                              Change
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                closePhonePasswordModal();
                                setPhonePasswordModal({type: 'remove_password'});
                              }}
                              className="px-2 py-1 text-[10px] font-medium rounded-lg border border-red-200 text-red-600"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 mb-2">
                      Tap any app to hide it anytime.{' '}
                      {hasHiddenPassword
                        ? 'Unhiding requires your password and confirmation.'
                        : config.impulseShieldSeconds > 0
                          ? `Unhiding waits ${config.impulseShieldSeconds}s (Impulse Shield).`
                          : 'Set a password above to lock unhiding.'}
                    </p>
                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={hiddenSearch}
                        onChange={(e) => setHiddenSearch(e.target.value)}
                        placeholder="Search installed apps..."
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      {filteredSettingsApps.map((app) => {
                        const isHidden = hiddenSet.has(app.id);
                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => handlePhoneHiddenClick(app)}
                            className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 truncate">
                                  {getDisplayName(app)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {isHidden ? 'Hidden from Home screen' : 'Visible'}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                                isHidden ? 'text-amber-700' : 'text-slate-500'
                              }`}
                            >
                              {isHidden ? (
                                <>
                                  {hasHiddenPassword ? <Lock className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                  Hidden
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  Hide
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {settingsTab === 'habits' && (
                  <div className="space-y-2.5">
                    {/* 2x2 Summary Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Screen Time
                        </div>
                        <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                          {formatDurationCompact(usageTotals.totalSeconds)}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-500 flex items-center gap-1">
                          <Flame className="w-3 h-3" /> App Launches
                        </div>
                        <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                          {usageTotals.totalOpens} ({usageStats.unlocksToday} unlocks)
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-500 flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 text-emerald-600" /> Pauses Saved
                        </div>
                        <div className="text-base font-bold text-emerald-700 mt-0.5 tabular-nums">
                          {usageStats.mindfulCancelsToday} canceled
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-500 flex items-center gap-1">
                          <Timer className="w-3 h-3 text-amber-600" /> Cooldown Gate
                        </div>
                        <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                          {config.cooldownMinutes > 0 ? `${config.cooldownMinutes}m` : 'Off'}
                        </div>
                      </div>
                    </div>

                    {/* App Breakdown */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 bg-slate-50/70">
                        <span className="text-[11px] font-semibold text-slate-800">
                          Most Used Today
                        </span>
                        <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setHabitsSortBy('time')}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-md ${
                              habitsSortBy === 'time' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                            }`}
                          >
                            Time
                          </button>
                          <button
                            type="button"
                            onClick={() => setHabitsSortBy('opens')}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-md ${
                              habitsSortBy === 'opens' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                            }`}
                          >
                            Opens
                          </button>
                        </div>
                      </div>

                      {sortedHabitsRows.length === 0 ? (
                        <div className="p-4 text-center text-[11px] text-slate-500">
                          Open apps on the Home screen to record time spent & frequency.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {sortedHabitsRows.map((row) => (
                            <div
                              key={row.app.id}
                              className="flex items-center justify-between gap-2 px-3 py-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <AppIconGlyph
                                  iconKey={row.app.iconKey}
                                  accentColor={row.app.accentColor}
                                  surfaceColor={row.app.surfaceColor}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-900 truncate">
                                    {row.displayName}
                                  </div>
                                  <div className="text-[10px] text-slate-500 tabular-nums">
                                    {formatDurationCompact(row.secondsToday)} · {row.opensToday}×
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleFrictionApp(row.app.id)}
                                className={`px-2 py-1 text-[10px] font-medium rounded-lg border shrink-0 ${
                                  row.isFriction
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {row.isFriction ? 'Friction On' : '+ Friction'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Active Wellbeing Guards Summary */}
                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                      <div className="flex items-center justify-between px-3 py-2.5">
                        <div>
                          <div className="font-medium text-slate-800">Evening Wind-Down</div>
                          <div className="text-[10px] text-slate-500">
                            {formatHourLabel(config.windDownStartHour)} – {formatHourLabel(config.windDownEndHour)}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={config.windDownEnabled}
                          onChange={(e) => {
                            const next = e.target.checked;
                            if (!next) {
                              guardWeakeningAction('Disable Wind-Down Schedule', () =>
                                onChangeConfig((prev) => ({...prev, windDownEnabled: false})),
                              );
                            } else {
                              onChangeConfig((prev) => ({...prev, windDownEnabled: true}));
                            }
                          }}
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </div>

                      <div className="flex items-center justify-between px-3 py-2.5">
                        <div>
                          <div className="font-medium text-slate-800">Work Focus Schedule</div>
                          <div className="text-[10px] text-slate-500">
                            {formatHourLabel(config.workStartHour)} – {formatHourLabel(config.workEndHour)} · {config.workHiddenAppIds.length} paused
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={config.workHoursEnabled}
                          onChange={(e) => {
                            const next = e.target.checked;
                            if (!next) {
                              guardWeakeningAction('Disable Work Focus Schedule', () =>
                                onChangeConfig((prev) => ({...prev, workHoursEnabled: false})),
                              );
                            } else {
                              onChangeConfig((prev) => ({...prev, workHoursEnabled: true}));
                            }
                          }}
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </div>

                      <div className="flex items-center justify-between px-3 py-2.5">
                        <div>
                          <div className="font-medium text-slate-800">Intention Prompt</div>
                          <div className="text-[10px] text-slate-500">
                            For {config.frictionAppIds.length} flagged apps
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={config.requireIntentionPrompt}
                          onChange={(e) => {
                            const next = e.target.checked;
                            if (!next) {
                              guardWeakeningAction('Disable Intention Prompts', () =>
                                onChangeConfig((prev) => ({...prev, requireIntentionPrompt: false})),
                              );
                            } else {
                              onChangeConfig((prev) => ({...prev, requireIntentionPrompt: true}));
                            }
                          }}
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </div>
                    </div>

                    {usageStats.intentionLogs.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-xl p-3">
                        <div className="text-[11px] font-semibold text-slate-800 mb-1.5">
                          Recent Intentions
                        </div>
                        <div className="space-y-1">
                          {usageStats.intentionLogs.slice(0, 4).map((entry) => (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-2 text-[11px] text-slate-600"
                            >
                              <span className="truncate">
                                <strong className="text-slate-800">{entry.appName}:</strong> {entry.reason}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                                {entry.budgetMinutes ? `${entry.budgetMinutes}m` : 'Open'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {settingsTab === 'display' && (
                  <div className="space-y-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        Home Layout Mode (3 Options)
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLayoutMode('grid_icons')}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            config.layoutMode === 'grid_icons'
                              ? 'border-blue-600 bg-blue-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold text-slate-900">
                            Icons (6×4)
                          </div>
                          <div className="text-[9.5px] text-slate-500 mt-0.5 leading-tight">
                            Static 6 + Grid
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutMode('text_only')}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            config.layoutMode === 'text_only'
                              ? 'border-blue-600 bg-blue-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold text-slate-900">
                            Names Only
                          </div>
                          <div className="text-[9.5px] text-slate-500 mt-0.5 leading-tight">
                            A–Z list + 6
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutMode('type_to_open')}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            config.layoutMode === 'type_to_open'
                              ? 'border-blue-600 bg-blue-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold text-slate-900">
                            Type Open
                          </div>
                          <div className="text-[9.5px] text-slate-500 mt-0.5 leading-tight">
                            Search + Static 6
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Mindful delay before opening apps
                        </span>
                        <input
                          type="checkbox"
                          checked={config.mindfulLaunchDelayEnabled}
                          onChange={(e) => {
                            const next = e.target.checked;
                            if (!next) {
                              guardWeakeningAction('Disable Mindful Open Delay', () =>
                                onChangeConfig((prev) => ({
                                  ...prev,
                                  mindfulLaunchDelayEnabled: false,
                                })),
                              );
                            } else {
                              onChangeConfig((prev) => ({
                                ...prev,
                                mindfulLaunchDelayEnabled: true,
                              }));
                            }
                          }}
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                      {config.mindfulLaunchDelayEnabled && (
                        <>
                          <div className="flex items-center justify-between px-3 py-2">
                            <span className="text-xs text-slate-600">Delay length</span>
                            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                              {([1, 2, 3, 5] as MindfulDelaySeconds[]).map((sec) => (
                                <button
                                  key={sec}
                                  type="button"
                                  onClick={() =>
                                    onChangeConfig((prev) => ({
                                      ...prev,
                                      mindfulDelaySeconds: sec,
                                    }))
                                  }
                                  className={`px-2 py-0.5 text-[11px] font-medium rounded-md tabular-nums ${
                                    config.mindfulDelaySeconds === sec
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  {sec}s
                                </button>
                              ))}
                            </div>
                          </div>
                          <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                            <span className="text-xs font-medium text-slate-800 pr-2">
                              Skip delay for Static 6 apps
                            </span>
                            <input
                              type="checkbox"
                              checked={config.exemptStaticFromDelay}
                              onChange={(e) =>
                                onChangeConfig((prev) => ({
                                  ...prev,
                                  exemptStaticFromDelay: e.target.checked,
                                }))
                              }
                              className="accent-blue-600 w-4 h-4 shrink-0"
                            />
                          </label>
                        </>
                      )}
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Daily unlocks & screen time on Home
                        </span>
                        <input
                          type="checkbox"
                          checked={config.showDailyStatsBanner}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              showDailyStatsBanner: e.target.checked,
                            }))
                          }
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Greyscale mode (monochrome)
                        </span>
                        <input
                          type="checkbox"
                          checked={config.grayscaleMode}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              grayscaleMode: e.target.checked,
                            }))
                          }
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                      {effectiveLayoutMode === 'grid_icons' && (
                        <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                          <span className="text-xs font-medium text-slate-800">
                            Show app labels
                          </span>
                          <input
                            type="checkbox"
                            checked={config.showAppLabels}
                            onChange={(e) =>
                              onChangeConfig((prev) => ({
                                ...prev,
                                showAppLabels: e.target.checked,
                              }))
                            }
                            className="accent-blue-600 w-4 h-4"
                          />
                        </label>
                      )}
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Exclude static 6 from scroll list
                        </span>
                        <input
                          type="checkbox"
                          checked={config.excludeStaticFromScrollGrid}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              excludeStaticFromScrollGrid: e.target.checked,
                            }))
                          }
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                      <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                        <span className="text-xs font-medium text-slate-800 pr-2">
                          Calm Notification Digest on Widgets
                        </span>
                        <input
                          type="checkbox"
                          checked={config.calmDigestEnabled}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              calmDigestEnabled: e.target.checked,
                            }))
                          }
                          className="accent-blue-600 w-4 h-4 shrink-0"
                        />
                      </label>
                      {hasHiddenPassword && (
                        <label className="flex items-center justify-between px-3 py-2.5 cursor-pointer">
                          <span className="text-xs font-medium text-slate-800 pr-2">
                            Lock Launcher Settings with password
                          </span>
                          <input
                            type="checkbox"
                            checked={config.lockAllSettingsWithPassword}
                            onChange={(e) =>
                              onChangeConfig((prev) => ({
                                ...prev,
                                lockAllSettingsWithPassword: e.target.checked,
                              }))
                            }
                            className="accent-blue-600 w-4 h-4 shrink-0"
                          />
                        </label>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-xs font-semibold text-slate-800">
                        Home Wallpaper (Solid Pastels)
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 mb-2">
                        Solid colors only — no images on Home Screen.
                      </p>
                      <div className="grid grid-cols-4 gap-2">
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
                              className={`p-1 rounded-lg border text-center transition-colors ${
                                active
                                  ? 'border-blue-600 bg-blue-50/50'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div
                                className="w-full h-7 rounded-md mb-1 border border-black/5"
                                style={{backgroundColor: wp.swatch}}
                              />
                              <div className="text-[9px] font-medium text-slate-700 truncate">
                                {wp.name}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-800">
                          Lock Screen Background
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setLockScreenOpen(true);
                          }}
                          className="text-[10px] font-medium text-blue-600 hover:underline"
                        >
                          Preview
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-500 mb-2">
                        Choose a photo from your Photos for the Lock Screen only.
                      </p>
                      <input
                        ref={lockPhotoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePickLockPhoto}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => lockPhotoInputRef.current?.click()}
                        className="w-full mb-2 py-2 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                        {config.customLockScreenPhoto
                          ? 'Change Photo from Photos'
                          : 'Choose Photo from Photos'}
                      </button>
                      {config.customLockScreenPhoto ? (
                        <div className="flex items-center justify-between gap-2 p-2 rounded-lg border border-blue-600 bg-blue-50/40">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-10 h-10 rounded-md bg-cover bg-center border border-black/10 shrink-0"
                              style={{
                                backgroundImage: `url(${config.customLockScreenPhoto})`,
                              }}
                            />
                            <span className="text-[11px] font-medium text-slate-800 truncate">
                              My Photo
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeConfig((prev) => ({
                                ...prev,
                                customLockScreenPhoto: '',
                                lockScreenWallpaper: 'match_home',
                              }))
                            }
                            className="px-2 py-1 text-[10px] font-medium text-red-600 hover:bg-red-50 rounded-md shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10px] text-slate-500">
                          No preset lock screen wallpapers — matches your solid pastel unless you add a photo.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Impulse Shield Countdown Modal inside Phone Settings */}
              {impulseShieldPrompt && (
                <div className="absolute inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="w-full bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 space-y-3 text-center">
                    <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Impulse Shield Active
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">
                        Wait before changing <strong>{impulseShieldPrompt.label}</strong>
                      </p>
                    </div>
                    <div className="text-2xl font-bold text-slate-900 tabular-nums">
                      {impulseShieldPrompt.secondsLeft}s
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setImpulseShieldPrompt(null)}
                        className="flex-1 py-2 text-[11px] font-medium rounded-xl border border-slate-200 text-slate-700"
                      >
                        Keep Limit
                      </button>
                      <button
                        type="button"
                        disabled={impulseShieldPrompt.secondsLeft > 0}
                        onClick={() => {
                          const fn = impulseShieldPrompt.onConfirm;
                          setImpulseShieldPrompt(null);
                          fn();
                        }}
                        className="flex-1 py-2 text-[11px] font-medium rounded-xl bg-slate-900 text-white disabled:opacity-40"
                      >
                        {impulseShieldPrompt.secondsLeft > 0 ? 'Waiting...' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Password & Confirmation Dialog inside Phone Settings */}
              {phonePasswordModal && (
                <div className="absolute inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
                  <form
                    onSubmit={handlePhonePasswordModalSubmit}
                    className="w-full bg-white rounded-2xl p-4 shadow-2xl space-y-2.5 border border-slate-200"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Lock className="w-3.5 h-3.5 text-slate-700" />
                      <span>
                        {phonePasswordModal.type === 'set' && 'Set Password'}
                        {phonePasswordModal.type === 'change' && 'Change Password'}
                        {phonePasswordModal.type === 'remove_password' && 'Remove Password'}
                        {phonePasswordModal.type === 'unhide' &&
                          (phonePasswordModal.step === 'password'
                            ? `Unhide ${phonePasswordModal.app.name}`
                            : `Confirm Unhide`)}
                      </span>
                    </div>

                    {phonePasswordModal.type === 'set' && (
                      <>
                        <p className="text-[11px] text-slate-500">
                          Required before removing an app from Hidden Apps.
                        </p>
                        <input
                          type="password"
                          maxLength={128}
                          value={phoneNewPwd}
                          onChange={(e) => setPhoneNewPwd(e.target.value)}
                          placeholder="Password (4–128 chars)..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                        <input
                          type="password"
                          value={phoneConfirmPwd}
                          onChange={(e) => setPhoneConfirmPwd(e.target.value)}
                          placeholder="Confirm password..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                      </>
                    )}

                    {phonePasswordModal.type === 'change' && (
                      <>
                        <input
                          type="password"
                          value={phoneCurrentPwd}
                          onChange={(e) => setPhoneCurrentPwd(e.target.value)}
                          placeholder="Current password..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                        <input
                          type="password"
                          maxLength={128}
                          value={phoneNewPwd}
                          onChange={(e) => setPhoneNewPwd(e.target.value)}
                          placeholder="New password (4–128 chars)..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                        <input
                          type="password"
                          value={phoneConfirmPwd}
                          onChange={(e) => setPhoneConfirmPwd(e.target.value)}
                          placeholder="Confirm new password..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                      </>
                    )}

                    {phonePasswordModal.type === 'remove_password' && (
                      <>
                        <p className="text-[11px] text-slate-500">
                          Enter current password to confirm removal.
                        </p>
                        <input
                          type="password"
                          value={phoneCurrentPwd}
                          onChange={(e) => setPhoneCurrentPwd(e.target.value)}
                          placeholder="Current password..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                      </>
                    )}

                    {phonePasswordModal.type === 'unhide' && phonePasswordModal.step === 'password' && (
                      <>
                        <p className="text-[11px] text-slate-500">
                          Enter password to remove {phonePasswordModal.app.name} from Hidden Apps.
                        </p>
                        <input
                          type="password"
                          value={phoneCurrentPwd}
                          onChange={(e) => setPhoneCurrentPwd(e.target.value)}
                          placeholder="Enter password..."
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                      </>
                    )}

                    {phonePasswordModal.type === 'unhide' && phonePasswordModal.step === 'confirm' && (
                      <p className="text-xs text-slate-700">
                        Confirm removing <strong>{phonePasswordModal.app.name}</strong> from Hidden Apps?
                      </p>
                    )}

                    {phonePasswordError && (
                      <p className="text-[11px] text-red-600">{phonePasswordError}</p>
                    )}

                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={closePhonePasswordModal}
                        className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-slate-900 text-white"
                      >
                        {phonePasswordModal.type === 'unhide'
                          ? phonePasswordModal.step === 'password'
                            ? 'Next'
                            : 'Confirm Remove'
                          : phonePasswordModal.type === 'remove_password'
                            ? 'Confirm Remove'
                            : 'Save'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Slot App Picker Modal inside Phone (excludes Hidden Apps) */}
              {pickingSlotIndex !== null && (
                <div className="absolute inset-0 z-40 bg-slate-900/40 flex items-end">
                  <div className="w-full h-[78%] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                      <span className="text-xs font-semibold text-slate-900">
                        Select App for Static Slot {pickingSlotIndex + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickingSlotIndex(null)}
                        className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center"
                      >
                        <X className="w-4 h-4 text-slate-600" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-2">
                      {nonHiddenApps.map((app) => {
                        const selected =
                          config.staticAppIds[pickingSlotIndex] === app.id;
                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => assignStaticSlot(pickingSlotIndex, app.id)}
                            className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-slate-50 rounded-lg"
                          >
                            <div className="flex items-center gap-2.5">
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                              <span className="text-xs font-medium text-slate-900">
                                {getDisplayName(app)}
                              </span>
                            </div>
                            {selected ? (
                              <Check className="w-4 h-4 text-blue-600" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-300" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Group App Member Picker & Rename Modal inside Phone */}
              {editingGroup && (
                <div className="absolute inset-0 z-40 bg-slate-900/40 flex items-end">
                  <div className="w-full h-[80%] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl">
                    <div className="px-4 py-3 border-b border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <FolderPlus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>Edit Folder</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingGroupId(null)}
                          className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center shrink-0"
                        >
                          <X className="w-4 h-4 text-slate-600" />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={30}
                        value={editingGroup.name}
                        onChange={(e) => renameGroup(editingGroup.id, e.target.value)}
                        placeholder="Folder name..."
                        className="w-full px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                    </div>
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-2">
                      {nonHiddenApps.map((app) => {
                        const inGroup = editingGroup.appIds.includes(app.id);
                        return (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => toggleAppInGroup(editingGroup.id, app.id)}
                            className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-slate-50 rounded-lg"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <AppIconGlyph
                                iconKey={app.iconKey}
                                accentColor={app.accentColor}
                                surfaceColor={app.surfaceColor}
                                size="sm"
                              />
                              <span className="text-xs font-medium text-slate-900 truncate">
                                {getDisplayName(app)}
                              </span>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                                inGroup
                                  ? 'bg-blue-600 text-white'
                                  : 'border border-slate-300 bg-white'
                              }`}
                            >
                              {inGroup && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* RE-OPEN COOLDOWN LOOP BREAKER OVERLAY */}
          {cooldownApp && !settingsOpen && !launchedApp && (
            <div className="absolute inset-0 z-40 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-5">
              <div className="w-full max-w-[280px] rounded-3xl bg-white text-slate-900 p-5 shadow-2xl border border-slate-200 flex flex-col items-center text-center">
                <AppIconGlyph
                  iconKey={cooldownApp.app.iconKey}
                  accentColor={cooldownApp.app.accentColor}
                  surfaceColor={cooldownApp.app.surfaceColor}
                  size="lg"
                />
                <div className="text-sm font-semibold text-slate-900 mt-3">
                  {getDisplayName(cooldownApp.app)} in Cooldown
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {cooldownApp.minsAgo === 0
                    ? 'You just closed this app moments ago.'
                    : `Closed ${cooldownApp.minsAgo}m ago.`}{' '}
                  <strong>{cooldownApp.minsLeft}m left</strong> in your {config.cooldownMinutes}m cooldown.
                </p>
                {usageStats.byApp[cooldownApp.app.id] && (
                  <div className="mt-2.5 px-3 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-700 tabular-nums">
                    Opened {usageStats.byApp[cooldownApp.app.id].opensToday}× today ·{' '}
                    {formatDurationCompact(usageStats.byApp[cooldownApp.app.id].secondsToday)} used
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    recordMindfulCancel();
                    setCooldownApp(null);
                  }}
                  className="w-full mt-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
                >
                  Stay Off {getDisplayName(cooldownApp.app)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = cooldownApp.app;
                    setCooldownApp(null);
                    proceedToDelayOrIntention(target);
                  }}
                  className="mt-2.5 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  Open anyway
                </button>
              </div>
            </div>
          )}

          {/* MINDFUL OPEN DELAY & INTENTION PROMPT OVERLAY */}
          {pendingLaunchApp && !settingsOpen && !launchedApp && (
            <div className="absolute inset-0 z-40 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-[292px] rounded-3xl bg-white text-slate-900 p-5 shadow-2xl border border-slate-200 flex flex-col items-center text-center">
                <AppIconGlyph
                  iconKey={pendingLaunchApp.iconKey}
                  accentColor={pendingLaunchApp.accentColor}
                  surfaceColor={pendingLaunchApp.surfaceColor}
                  size="lg"
                />
                <div className="text-sm font-semibold text-slate-900 mt-3">
                  Opening {getDisplayName(pendingLaunchApp)}
                </div>

                {usageStats.byApp[pendingLaunchApp.id] && (
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {usageStats.byApp[pendingLaunchApp.id].opensToday} opens ·{' '}
                    {formatDurationCompact(usageStats.byApp[pendingLaunchApp.id].secondsToday)} today
                  </div>
                )}

                {pendingNeedsDelay && (
                  <div className="w-full mt-3">
                    <div className="text-xs text-slate-600 tabular-nums">
                      {remainingMs > 0
                        ? `Take a breath · ${Math.max(1, Math.ceil(remainingMs / 1000))}s`
                        : 'Ready when you are'}
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full bg-slate-900 transition-[width] duration-75"
                        style={{
                          width: `${Math.min(100, ((delayTotalMs - remainingMs) / delayTotalMs) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {pendingNeedsIntention && (
                  <div className="w-full mt-3.5 text-left space-y-2.5 border-t border-slate-100 pt-3">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Why are you opening this app?
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {INTENTION_CHIPS.map((chip) => {
                        const selected = intentionInput === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setIntentionInput(chip)}
                            className={`px-2 py-1 text-[10.5px] font-medium rounded-lg border transition-colors ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      maxLength={48}
                      value={intentionInput}
                      onChange={(e) => setIntentionInput(e.target.value)}
                      placeholder="Or type your intention..."
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600">Time budget</span>
                      <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                        {[
                          {label: '1m', val: 1},
                          {label: '5m', val: 5},
                          {label: '10m', val: 10},
                          {label: 'None', val: null},
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setIntentionBudgetMin(opt.val)}
                            className={`px-2 py-0.5 text-[10.5px] font-medium rounded-md tabular-nums ${
                              intentionBudgetMin === opt.val
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={remainingMs > 0}
                      onClick={() => {
                        const target = pendingLaunchApp;
                        const reason = intentionInput.trim() || 'Mindful open';
                        setPendingLaunchApp(null);
                        openAppSession(target, reason, intentionBudgetMin);
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-medium transition-colors"
                    >
                      {remainingMs > 0
                        ? `Wait ${Math.max(1, Math.ceil(remainingMs / 1000))}s...`
                        : `Continue (${intentionBudgetMin ? `${intentionBudgetMin}m timer` : 'No timer'})`}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    recordMindfulCancel();
                    setPendingLaunchApp(null);
                  }}
                  className="w-full mt-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
                >
                  Cancel & Stay Present
                </button>
              </div>
            </div>
          )}

          {/* LONG-PRESS APP ACTION MENU */}
          {actionMenuApp && !settingsOpen && !launchedApp && (
            <div
              className="absolute inset-0 z-40 bg-slate-950/55 backdrop-blur-xs flex items-end p-3"
              onClick={() => setActionMenuApp(null)}
            >
              <div
                className="w-full bg-white rounded-3xl p-4 shadow-2xl border border-slate-200 space-y-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
                  <AppIconGlyph
                    iconKey={actionMenuApp.iconKey}
                    accentColor={actionMenuApp.accentColor}
                    surfaceColor={actionMenuApp.surfaceColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {getDisplayName(actionMenuApp)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      {actionMenuApp.packageName}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const target = actionMenuApp;
                    setActionMenuApp(null);
                    setRenamingApp(target);
                    setRenameAppDraft(config.appAliases[target.id] || target.name);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-medium text-slate-800 text-left transition-colors"
                >
                  <Pencil className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>Rename Display Name</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const targetId = actionMenuApp.id;
                    setActionMenuApp(null);
                    toggleFrictionApp(targetId);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-medium text-slate-800 text-left transition-colors"
                >
                  <Timer className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {frictionSet.has(actionMenuApp.id)
                      ? 'Remove Mindful Friction'
                      : 'Add Intention & Cooldown Friction'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAppInfoApp(actionMenuApp);
                    setActionMenuApp(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-medium text-slate-800 text-left transition-colors"
                >
                  <Info className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>App Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = actionMenuApp;
                    setActionMenuApp(null);
                    if (target.category === 'System') {
                      setUninstallNotice(`${target.name} is a system app and cannot be uninstalled.`);
                    } else {
                      setUninstallConfirmApp(target);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-red-50 text-xs font-medium text-red-600 text-left transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Uninstall</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleHidden(actionMenuApp.id);
                    setActionMenuApp(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-medium text-slate-700 text-left transition-colors"
                >
                  <EyeOff className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>Hide App</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActionMenuApp(null)}
                  className="w-full py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* RENAME APP DISPLAY NAME MODAL */}
          {renamingApp && (
            <div className="absolute inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveAppAlias(renamingApp.id, renameAppDraft);
                  setRenamingApp(null);
                }}
                className="w-full max-w-[270px] bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-900">
                  Rename {renamingApp.name}
                </div>
                <input
                  type="text"
                  autoFocus
                  maxLength={32}
                  value={renameAppDraft}
                  onChange={(e) => setRenameAppDraft(e.target.value)}
                  placeholder={renamingApp.name}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      saveAppAlias(renamingApp.id, '');
                      setRenamingApp(null);
                    }}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    Reset
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRenamingApp(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* FOLDER LONG-PRESS MENU / RENAME */}
          {folderMenuGroup && (
            <div className="absolute inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  renameGroup(folderMenuGroup.id, renamingGroupDraft);
                  setFolderMenuGroup(null);
                }}
                className="w-full max-w-[270px] bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-900">
                  Folder: {folderMenuGroup.name}
                </div>
                <input
                  type="text"
                  maxLength={30}
                  value={renamingGroupDraft}
                  onChange={(e) => setRenamingGroupDraft(e.target.value)}
                  placeholder="Folder name..."
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                <div className="flex flex-col gap-1.5">
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-medium"
                  >
                    Save Folder Name
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = folderMenuGroup.id;
                      setFolderMenuGroup(null);
                      setSettingsTab('groups');
                      setEditingGroupId(id);
                      requestOpenSettings();
                    }}
                    className="w-full py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit Folder Apps
                  </button>
                  <button
                    type="button"
                    onClick={() => setFolderMenuGroup(null)}
                    className="w-full py-1.5 text-xs text-slate-500"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SETTINGS UNLOCK PROMPT */}
          {settingsUnlockPromptOpen && (
            <div className="absolute inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-5">
              <form
                onSubmit={handleSettingsUnlockSubmit}
                className="w-full max-w-[270px] bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 space-y-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Unlock Launcher Settings</span>
                </div>
                <input
                  type="password"
                  autoFocus
                  value={settingsUnlockInput}
                  onChange={(e) => {
                    setSettingsUnlockInput(e.target.value);
                    setSettingsUnlockError('');
                  }}
                  placeholder="Enter password..."
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
                {settingsUnlockError && (
                  <p className="text-[11px] text-red-600">{settingsUnlockError}</p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSettingsUnlockPromptOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                  >
                    Unlock
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SIMULATED ANDROID APP INFO SCREEN */}
          {appInfoApp && (
            <div className="absolute inset-0 top-8 z-30 bg-slate-50 text-slate-900 flex flex-col rounded-t-[28px]">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 bg-white rounded-t-[28px]">
                <button
                  type="button"
                  onClick={() => setAppInfoApp(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center"
                  aria-label="Back from App Info"
                >
                  <ArrowLeft className="w-4 h-4 text-slate-700" />
                </button>
                <span className="text-sm font-semibold">App info</span>
              </div>

              <div className="flex-1 p-5 space-y-5 overflow-y-auto">
                <div className="flex flex-col items-center text-center pt-2">
                  <AppIconGlyph
                    iconKey={appInfoApp.iconKey}
                    accentColor={appInfoApp.accentColor}
                    surfaceColor={appInfoApp.surfaceColor}
                    size="lg"
                  />
                  <h3 className="text-base font-semibold text-slate-900 mt-3">
                    {appInfoApp.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {appInfoApp.category} · Installed
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = appInfoApp;
                      setAppInfoApp(null);
                      requestLaunchApp(target);
                    }}
                    className="py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = appInfoApp;
                      setAppInfoApp(null);
                      if (target.category === 'System') {
                        setUninstallNotice(`${target.name} is a system app and cannot be uninstalled.`);
                      } else {
                        setUninstallConfirmApp(target);
                      }
                    }}
                    className="py-2 rounded-xl border border-red-200 bg-white text-red-600 text-xs font-medium hover:bg-red-50"
                  >
                    Uninstall
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500">Package ID</span>
                    <span className="font-mono text-[11px] text-slate-800 truncate">
                      {appInfoApp.packageName}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-slate-500">Today&apos;s usage</span>
                    <span className="text-slate-800 tabular-nums">
                      {usageStats.byApp[appInfoApp.id]
                        ? `${formatDurationCompact(usageStats.byApp[appInfoApp.id].secondsToday)} · ${usageStats.byApp[appInfoApp.id].opensToday}×`
                        : '0m · 0×'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-slate-500">Open delay</span>
                    <span className="text-slate-800">
                      {config.mindfulLaunchDelayEnabled
                        ? `${config.mindfulDelaySeconds}s${config.exemptStaticFromDelay && staticApps.some((s) => s?.id === appInfoApp.id) ? ' (Static 6 exempt)' : ''}`
                        : 'Instant'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SIMULATED UNINSTALL CONFIRMATION */}
          {uninstallConfirmApp && (
            <div className="absolute inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-5">
              <div className="w-full max-w-[270px] bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 space-y-3">
                <div className="text-sm font-semibold text-slate-900">
                  Uninstall {uninstallConfirmApp.name}?
                </div>
                <p className="text-xs text-slate-600">
                  Do you want to uninstall this app? (On Android, this opens the system uninstall prompt.)
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setUninstallConfirmApp(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = uninstallConfirmApp;
                      setUninstalledSimIds((prev) => {
                        const next = new Set(prev);
                        next.add(target.id);
                        return next;
                      });
                      setUninstallConfirmApp(null);
                      setUninstallNotice(`Uninstalled ${target.name}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                  >
                    Uninstall
                  </button>
                </div>
              </div>
            </div>
          )}

          {uninstallNotice && (
            <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-full bg-slate-900/90 text-white text-[11px] font-medium whitespace-nowrap shadow-lg">
              {uninstallNotice}
            </div>
          )}

          {/* SIMULATED APP LAUNCH SPLASH WITH LIVE SESSION TIMER */}
          {launchedApp && (
            <div className="absolute inset-0 top-8 z-30 bg-white text-slate-900 flex flex-col items-center justify-between p-6 rounded-t-[28px] animate-in fade-in duration-150">
              <div className="w-full flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>Session {formatTimerClock(launchedElapsedSec)}</span>
                {activeBudgetMinutes != null && (
                  <span className={isBudgetReached ? 'text-amber-700 font-semibold' : ''}>
                    Goal: {activeBudgetMinutes}m
                  </span>
                )}
              </div>

              <div className="flex flex-col items-center text-center">
                <AppIconGlyph
                  iconKey={launchedApp.iconKey}
                  accentColor={launchedApp.accentColor}
                  surfaceColor={launchedApp.surfaceColor}
                  size="lg"
                />
                <h3 className="text-lg font-semibold text-slate-900 mt-4">
                  {getDisplayName(launchedApp)}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  {launchedApp.packageName}
                </p>
                {usageStats.byApp[launchedApp.id] && (
                  <div className="mt-3 px-3 py-1 rounded-full bg-slate-100 text-[11px] text-slate-700 font-medium tabular-nums">
                    Today: {formatDurationCompact(usageStats.byApp[launchedApp.id].secondsToday)} ·{' '}
                    {usageStats.byApp[launchedApp.id].opensToday} opens
                  </div>
                )}

                {isBudgetReached && !budgetNoticeDismissed ? (
                  <div className="mt-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2 max-w-[250px]">
                    <div className="font-semibold">
                      Your {activeBudgetMinutes}m time budget is up
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Ready to put {getDisplayName(launchedApp)} down and return to {config.launcherName || 'Home'}?
                    </p>
                    <button
                      type="button"
                      onClick={() => setBudgetNoticeDismissed(true)}
                      className="text-[11px] font-medium text-amber-700 underline"
                    >
                      Dismiss nudge
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 mt-4 max-w-[220px]">
                    Screen time counts live while this app is open.
                  </p>
                )}
              </div>

              <div className="w-full space-y-2 mb-3">
                <button
                  type="button"
                  onClick={() => {
                    setLaunchedElapsedSec((s) => s + 60);
                    onChangeUsageStats((prev) => {
                      const rec = prev.byApp[launchedApp.id] ?? {
                        opensToday: 1,
                        secondsToday: 0,
                        lastClosedAt: 0,
                      };
                      return {
                        ...prev,
                        byApp: {
                          ...prev.byApp,
                          [launchedApp.id]: {
                            ...rec,
                            secondsToday: rec.secondsToday + 60,
                          },
                        },
                      };
                    });
                  }}
                  className="w-full py-2 rounded-xl border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Simulate +1m spent
                </button>
                <button
                  type="button"
                  onClick={closeLaunchedApp}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
                >
                  Return to Launcher Home
                </button>
              </div>
            </div>
          )}

          {/* IN-PHONE INSTALLED APP WIDGET PICKER */}
          {widgetPickerOpen && !settingsOpen && !launchedApp && (
            <div className="absolute inset-0 z-40 bg-slate-900/45 flex items-end">
              <div className="w-full h-[78%] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Add Widget from Your Apps
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Pick a widget offered by an installed app
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWidgetPickerOpen(false)}
                    className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center"
                    aria-label="Close widget picker"
                  >
                    <X className="w-4 h-4 text-slate-600" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-3 py-1">
                  {INSTALLED_APP_WIDGETS.map((item) => {
                    const sourceApp = appById.get(item.appId);
                    const active =
                      config.widgets.find((w) => w.id === item.id)?.enabled ?? false;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleWidget(item.id)}
                        className="w-full flex items-center justify-between gap-2.5 py-2.5 px-1 text-left hover:bg-slate-50 rounded-lg"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {sourceApp && (
                            <AppIconGlyph
                              iconKey={sourceApp.iconKey}
                              accentColor={sourceApp.accentColor}
                              surfaceColor={sourceApp.surfaceColor}
                              size="sm"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 truncate">
                              {item.widgetName}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {sourceApp?.name ?? 'App'} · {item.sizeLabel}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-md border shrink-0 ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {active ? 'Added' : 'Add'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SIMULATED LOCK SCREEN (IMAGES ALLOWED HERE ONLY) */}
          {lockScreenOpen && (
            <div className="absolute inset-0 z-20 flex flex-col justify-between">
              {lockImageSrc ? (
                <>
                  <img
                    src={lockImageSrc}
                    alt="Lock screen photo background"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                  <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-slate-950/45 via-slate-950/15 to-slate-950/50" />
                </>
              ) : (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{backgroundColor: wallpaper.swatch}}
                />
              )}

              <div
                className={`relative z-10 flex flex-col items-center pt-16 px-6 text-center ${
                  isLightLock ? 'text-slate-900' : 'text-white'
                }`}
              >
                <Lock className="w-5 h-5 opacity-75 mb-3" />
                <div className="text-6xl font-semibold tracking-tight tabular-nums leading-none">
                  {timeText}
                </div>
                <div className="text-sm font-medium mt-2 opacity-85">{fullDateText}</div>
              </div>

              <div
                className={`relative z-10 flex flex-col items-center pb-5 px-6 ${
                  isLightLock ? 'text-slate-900' : 'text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeUsageStats((prev) => ({
                      ...prev,
                      dateKey: getTodayDateKey(),
                      unlocksToday:
                        prev.dateKey === getTodayDateKey() ? prev.unlocksToday + 1 : 1,
                    }));
                    setLockScreenOpen(false);
                    setActivePage('home');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium backdrop-blur-md transition-colors mb-3 ${
                    isLightLock
                      ? 'bg-slate-900/12 hover:bg-slate-900/20 text-slate-900'
                      : 'bg-white/18 hover:bg-white/28 text-white'
                  }`}
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Tap to Unlock to Home
                </button>
                <div
                  className={`w-24 h-1 rounded-full ${
                    isLightLock ? 'bg-slate-900/50' : 'bg-white/65'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Gesture Tip Underneath Phone */}
      <p className="text-xs text-slate-500 mt-3 text-center max-w-[330px]">
        {lockScreenOpen
          ? 'Lock Screen preview: tapping Unlock increments today’s unlock counter.'
          : effectiveLayoutMode === 'type_to_open'
            ? 'Type-to-Open view: all apps stay hidden until you type a name above.'
            : effectiveLayoutMode === 'text_only'
              ? 'Names-Only view: tap apps, inspect Habits via the top counter or Settings, or swipe right for Widgets & Calm Digest.'
              : 'Grid view (6×4): tap apps, long-press to flag friction/rename/hide, or swipe right for Widgets & Calm Digest.'}
      </p>
    </div>
  );
};

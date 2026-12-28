import { create } from 'zustand';
import {
  createBlankWorkspacePreset,
  createCareerTransitionPreset,
} from '../data/presets';
import { syncTrunks } from '../engine/branching';
import { generateDeterministicSeed } from '../engine/prng';
import {
  forkScenario,
  getNextScenarioIdentity,
  simulateWorkspace,
} from '../engine/simulation';
import {
  deleteWorkspaceLocal,
  loadAllWorkspacesLocal,
  saveWorkspaceLocal,
  type UnreadableWorkspace,
} from '../storage/db';
import { createDecisionRecord, type LockDecisionInput } from '../engine/blackbox/freeze';
import { ChronosWorkspaceSchema, CURRENT_SCHEMA_VERSION } from '../types/chronos';
import type {
  ChronosWorkspace,
  DecisionRecord,
  FinancialSnapshot,
  IncomeSchedule,
  ScenarioSimulationResult,
  ScenarioStrategy,
  StressConfig,
  TimelineEvent,
  TimelineScenario,
} from '../types/chronos';

export type ChronosTheme = 'dark' | 'light';
export type ChronosTab = 'explorer' | 'sandbox' | 'compare' | 'ledger';
export type TrajectorySubTab = 'chart' | 'compare' | 'ledger' | 'tornado' | 'stress' | 'blackbox';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'neutral' | 'safe' | 'warn';
}

const MAX_HISTORY_ENTRIES = 20;
const MAX_DECISIONS = 12;
const MAX_TITLE_LENGTH = 100;

interface ChronosState {
  workspace: ChronosWorkspace;
  savedWorkspaces: ChronosWorkspace[];
  simulations: Record<string, ScenarioSimulationResult>;
  historyPast: ChronosWorkspace[];
  historyFuture: ChronosWorkspace[];
  theme: ChronosTheme;
  activeTab: ChronosTab;
  trajectorySubTab: TrajectorySubTab;
  mobileControlsOpen: boolean;
  selectedMonth: number;
  isPlaying: boolean;
  inspectorOpen: boolean;
  showSeededBand: boolean;
  activeScenarioId: string;
  referenceScenarioId: string;
  commandPaletteOpen: boolean;
  jsonModalOpen: boolean;
  quickStartOpen: boolean;
  reportModalOpen: boolean;
  tourActive: boolean;
  tourStep: number;
  tourBannerDismissed: boolean;
  storageStatus: 'loading' | 'saved_local' | 'memory_only';
  lastSavedAt: string | null;
  /** Stored workspaces that failed validation at startup, kept aside for download. */
  unreadableWorkspaces: UnreadableWorkspace[];
  toast: ToastNotice | null;

  initialize: () => Promise<void>;
  setTheme: (theme: ChronosTheme) => void;
  toggleTheme: () => void;
  setActiveTab: (tab: ChronosTab) => void;
  setTrajectorySubTab: (tab: TrajectorySubTab) => void;
  setMobileControlsOpen: (open: boolean) => void;
  setSelectedMonth: (month: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  setShowSeededBand: (show: boolean) => void;
  setActiveScenarioId: (id: string) => void;
  setReferenceScenarioId: (id: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setJsonModalOpen: (open: boolean) => void;
  setQuickStartOpen: (open: boolean) => void;
  setReportModalOpen: (open: boolean) => void;
  lockDecisionOpen: boolean;
  setLockDecisionOpen: (open: boolean) => void;
  lockDecision: (input: Omit<LockDecisionInput, 'workspace' | 'now' | 'id'>) => string | null;
  updateDecisionActual: (
    decisionId: string,
    month: number,
    patch: { income?: number | null; expense?: number | null }
  ) => void;
  updateDecisionNotes: (decisionId: string, patch: { title?: string; lessons?: string }) => void;
  deleteDecision: (decisionId: string) => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  clearToast: () => void;
  undo: () => void;
  redo: () => void;
  startTour: (step?: number) => void;
  closeTour: (markSeen?: boolean) => void;
  setTourStep: (step: number) => void;
  dismissTourBanner: () => void;

  updateWorkspaceMeta: (patch: { title?: string; decisionQuestion?: string }) => void;
  updateSnapshot: (patch: Partial<FinancialSnapshot>) => void;
  updateIncomeSchedule: (patch: Partial<IncomeSchedule>) => void;
  setStressConfig: (config: StressConfig) => void;
  resetStressConfig: () => void;
  updateScenarioMeta: (
    scenarioId: string,
    patch: Partial<Pick<TimelineScenario, 'name' | 'description' | 'colorKey' | 'monteCarloSeed'>>
  ) => void;
  regenerateScenarioSeed: (scenarioId: string) => void;
  updateScenarioStrategy: (
    scenarioId: string,
    patch: Partial<ScenarioStrategy>
  ) => void;
  addScenario: () => void;
  forkScenarioAtMonth: (parentId: string, month: number) => void;
  deleteScenario: (scenarioId: string) => void;

  addEvent: (scenarioId: string, event: Omit<TimelineEvent, 'id'>) => void;
  updateEvent: (
    scenarioId: string,
    eventId: string,
    patch: Partial<TimelineEvent>
  ) => void;
  removeEvent: (scenarioId: string, eventId: string) => void;

  loadCareerPreset: () => void;
  applyWorkspacePreset: (preset: ChronosWorkspace) => void;
  createNewBlankWorkspace: () => void;
  switchWorkspace: (workspaceId: string) => void;
  deleteSavedWorkspace: (workspaceId: string) => void;
  importWorkspaceData: (incoming: ChronosWorkspace) => void;
  discardUnreadableWorkspace: (id: string) => void;
}

const initialWorkspace = createCareerTransitionPreset();
const initialSimulations = simulateWorkspace(
  initialWorkspace.snapshot,
  initialWorkspace.scenarios
);

function getInitialTheme(): ChronosTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = localStorage.getItem('chronos_theme_v2');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function applyThemeToDom(theme: ChronosTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0D0E0D' : '#F6F5F1');
  }
  try {
    localStorage.setItem('chronos_theme_v2', theme);
  } catch {
    // ignore storage errors
  }
}

/**
 * Single gate for every workspace change. A workspace that fails the schema cannot be loaded
 * again, so an invalid change is refused here instead of being saved and lost on refresh.
 */
function commitWorkspaceChange(
  set: (partial: Partial<ChronosState>) => void,
  get: () => ChronosState,
  nextWorkspace: ChronosWorkspace,
  extra?: Partial<ChronosState>,
  options?: { recordHistory?: boolean; toastMessage?: string; toastTone?: ToastNotice['tone'] }
) {
  const previousWorkspace = get().workspace;
  const shouldRecord = options?.recordHistory !== false;
  const nextHistoryPast = shouldRecord
    ? [...get().historyPast.slice(-(MAX_HISTORY_ENTRIES - 1)), previousWorkspace]
    : get().historyPast;
  const nextHistoryFuture = shouldRecord ? [] : get().historyFuture;

  const stamped: ChronosWorkspace = {
    ...nextWorkspace,
    scenarios: syncTrunks(nextWorkspace.scenarios),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  if (!ChronosWorkspaceSchema.safeParse(stamped).success) {
    get().showToast('Perubahan ditolak: nilainya di luar batas', 'warn');
    return;
  }
  const simulations = simulateWorkspace(stamped.snapshot, stamped.scenarios);
  const clampedMonth = Math.min(get().selectedMonth, stamped.snapshot.horizonMonths);

  const scenarioExists = stamped.scenarios.some(
    (s) => s.id === (extra?.activeScenarioId ?? get().activeScenarioId)
  );
  const nextActiveScenarioId = scenarioExists
    ? (extra?.activeScenarioId ?? get().activeScenarioId)
    : stamped.scenarios[0].id;

  const refExists = stamped.scenarios.some(
    (s) => s.id === (extra?.referenceScenarioId ?? get().referenceScenarioId)
  );
  const nextReferenceScenarioId = refExists
    ? (extra?.referenceScenarioId ?? get().referenceScenarioId)
    : stamped.scenarios[0].id;

  const currentSaved = get().savedWorkspaces;
  const updatedSaved = [
    stamped,
    ...currentSaved.filter((w) => w.id !== stamped.id),
  ];

  set({
    workspace: stamped,
    savedWorkspaces: updatedSaved,
    simulations,
    historyPast: nextHistoryPast,
    historyFuture: nextHistoryFuture,
    selectedMonth: clampedMonth,
    activeScenarioId: nextActiveScenarioId,
    referenceScenarioId: nextReferenceScenarioId,
    ...(options?.toastMessage
      ? {
          toast: {
            id: Date.now(),
            message: options.toastMessage,
            tone: options.toastTone ?? 'safe',
          },
        }
      : {}),
    ...extra,
  });

  void saveWorkspaceLocal(stamped).then((ok) => {
    set({
      storageStatus: ok ? 'saved_local' : 'memory_only',
      lastSavedAt: ok ? stamped.updatedAt : null,
    });
  });
}

function updateDecision(
  set: (partial: Partial<ChronosState>) => void,
  get: () => ChronosState,
  decisionId: string,
  change: (decision: DecisionRecord) => DecisionRecord
) {
  const ws = get().workspace;
  if (!ws.decisions?.some((d) => d.id === decisionId)) return;
  commitWorkspaceChange(set, get, {
    ...ws,
    decisions: ws.decisions.map((d) => (d.id === decisionId ? change(d) : d)),
  });
}

function getInitialTourBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem('chronos_tour_seen_v1') === '1';
  } catch {
    return false;
  }
}

function markTourSeenLocal() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('chronos_tour_seen_v1', '1');
  } catch {
    // ignore storage errors
  }
}

export const useChronosStore = create<ChronosState>((set, get) => ({
  workspace: initialWorkspace,
  savedWorkspaces: [initialWorkspace],
  simulations: initialSimulations,
  historyPast: [],
  historyFuture: [],
  theme: getInitialTheme(),
  activeTab: 'explorer',
  trajectorySubTab: 'chart',
  mobileControlsOpen: false,
  selectedMonth: 3,
  isPlaying: false,
  inspectorOpen: true,
  showSeededBand: false,
  activeScenarioId: initialWorkspace.scenarios[1].id,
  referenceScenarioId: initialWorkspace.scenarios[0].id,
  commandPaletteOpen: false,
  jsonModalOpen: false,
  quickStartOpen: false,
  reportModalOpen: false,
  lockDecisionOpen: false,
  tourActive: false,
  tourStep: 0,
  tourBannerDismissed: getInitialTourBannerDismissed(),
  storageStatus: 'loading',
  lastSavedAt: null,
  unreadableWorkspaces: [],
  toast: null,

  initialize: async () => {
    applyThemeToDom(get().theme);
    const { workspaces, activeId, unreadable } = await loadAllWorkspacesLocal();
    set({ unreadableWorkspaces: unreadable });
    if (workspaces.length > 0) {
      const chosen = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
      const simulations = simulateWorkspace(chosen.snapshot, chosen.scenarios);
      set({
        workspace: chosen,
        savedWorkspaces: workspaces,
        simulations,
        activeScenarioId: chosen.scenarios[1]?.id ?? chosen.scenarios[0].id,
        referenceScenarioId: chosen.scenarios[0].id,
        selectedMonth: Math.min(3, chosen.snapshot.horizonMonths),
        storageStatus: 'saved_local',
        lastSavedAt: chosen.updatedAt,
      });
    } else {
      const saved = await saveWorkspaceLocal(initialWorkspace);
      set({
        storageStatus: saved ? 'saved_local' : 'memory_only',
        lastSavedAt: saved ? initialWorkspace.updatedAt : null,
      });
    }
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    applyThemeToDom(next);
    set({ theme: next });
  },

  setActiveTab: (activeTab) => set({ activeTab, isPlaying: false }),
  setTrajectorySubTab: (trajectorySubTab) => set({ trajectorySubTab }),
  setMobileControlsOpen: (mobileControlsOpen) => set({ mobileControlsOpen }),
  setSelectedMonth: (month) => {
    const max = get().workspace.snapshot.horizonMonths;
    set({ selectedMonth: Math.max(0, Math.min(max, Math.round(month))) });
  },
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setShowSeededBand: (showSeededBand) => set({ showSeededBand }),
  setActiveScenarioId: (activeScenarioId) => set({ activeScenarioId }),
  setReferenceScenarioId: (referenceScenarioId) => set({ referenceScenarioId }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setJsonModalOpen: (jsonModalOpen) => set({ jsonModalOpen }),
  setQuickStartOpen: (quickStartOpen) => set({ quickStartOpen }),
  setReportModalOpen: (reportModalOpen) => set({ reportModalOpen }),
  setLockDecisionOpen: (lockDecisionOpen) => set({ lockDecisionOpen }),

  lockDecision: (input) => {
    const ws = get().workspace;
    if ((ws.decisions?.length ?? 0) >= MAX_DECISIONS) {
      get().showToast(`Maksimal ${MAX_DECISIONS} keputusan per workspace`, 'warn');
      return null;
    }
    // Presets keep a fixed id and get reloaded by the tour and the header, so a real
    // decision locked there would be overwritten: move it to a copy first.
    const isPreset = ws.isExampleData || ws.id.startsWith('preset-');
    const suffix = ' (salinan)';
    const target: ChronosWorkspace = isPreset
      ? {
          ...ws,
          id: `ws-${Date.now().toString(36)}`,
          title: `${ws.title.slice(0, MAX_TITLE_LENGTH - suffix.length)}${suffix}`,
          isExampleData: false,
          decisions: [],
        }
      : ws;
    const record = createDecisionRecord({ ...input, workspace: target, now: new Date() });
    const next: ChronosWorkspace = { ...target, decisions: [...(target.decisions ?? []), record] };
    // A workspace that fails the schema is dropped on the next load, so never save one.
    if (!ChronosWorkspaceSchema.safeParse({ ...next, schemaVersion: CURRENT_SCHEMA_VERSION }).success) {
      get().showToast('Keputusan tidak bisa dikunci karena datanya tidak valid', 'warn');
      return null;
    }
    commitWorkspaceChange(
      set,
      get,
      next,
      undefined,
      isPreset
        ? {
            toastMessage: 'Keputusan dikunci di salinan workspace supaya tidak tertimpa studi kasus',
            toastTone: 'neutral',
          }
        : { toastMessage: 'Keputusan dikunci', toastTone: 'safe' }
    );
    return record.id;
  },

  updateDecisionActual: (decisionId, month, patch) => {
    updateDecision(set, get, decisionId, (decision) => {
      const current = decision.actuals.find((a) => a.month === month);
      const next = {
        month,
        income: patch.income !== undefined ? patch.income : (current?.income ?? null),
        expense: patch.expense !== undefined ? patch.expense : (current?.expense ?? null),
      };
      const others = decision.actuals.filter((a) => a.month !== month);
      const actuals =
        next.income === null && next.expense === null ? others : [...others, next];
      return { ...decision, actuals: actuals.sort((a, b) => a.month - b.month) };
    });
  },

  updateDecisionNotes: (decisionId, patch) => {
    updateDecision(set, get, decisionId, (decision) => ({
      ...decision,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.lessons !== undefined ? { lessons: patch.lessons } : {}),
    }));
  },

  deleteDecision: (decisionId) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      decisions: (ws.decisions ?? []).filter((d) => d.id !== decisionId),
    });
  },
  showToast: (message, tone = 'safe') =>
    set({ toast: { id: Date.now(), message, tone } }),
  clearToast: () => set({ toast: null }),
  undo: () => {
    const { historyPast, historyFuture, workspace } = get();
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    const nextPast = historyPast.slice(0, -1);
    const nextFuture = [workspace, ...historyFuture.slice(0, MAX_HISTORY_ENTRIES - 1)];
    commitWorkspaceChange(
      set,
      get,
      previous,
      { historyPast: nextPast, historyFuture: nextFuture },
      { recordHistory: false, toastMessage: 'Perubahan terakhir dibatalkan (Undo)', toastTone: 'neutral' }
    );
  },
  redo: () => {
    const { historyPast, historyFuture, workspace } = get();
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const nextFuture = historyFuture.slice(1);
    const nextPast = [...historyPast.slice(-(MAX_HISTORY_ENTRIES - 1)), workspace];
    commitWorkspaceChange(
      set,
      get,
      next,
      { historyPast: nextPast, historyFuture: nextFuture },
      { recordHistory: false, toastMessage: 'Perubahan diterapkan ulang (Redo)', toastTone: 'neutral' }
    );
  },
  startTour: (step = 0) => {
    set({ tourActive: true, tourStep: Math.max(0, Math.min(5, step)) });
  },
  closeTour: (markSeen = true) => {
    if (markSeen) markTourSeenLocal();
    set({
      tourActive: false,
      tourBannerDismissed: markSeen ? true : get().tourBannerDismissed,
    });
  },
  setTourStep: (step) => set({ tourStep: Math.max(0, Math.min(5, step)) }),
  dismissTourBanner: () => {
    markTourSeenLocal();
    set({ tourBannerDismissed: true });
  },

  updateWorkspaceMeta: (patch) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      ...patch,
      isExampleData: false,
    });
  },

  updateSnapshot: (patch) => {
    const ws = get().workspace;
    const nextSnapshot: FinancialSnapshot = {
      ...ws.snapshot,
      ...patch,
    };
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      snapshot: nextSnapshot,
    });
  },

  updateIncomeSchedule: (patch) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      snapshot: {
        ...ws.snapshot,
        incomeSchedule: {
          ...ws.snapshot.incomeSchedule,
          ...patch,
        },
      },
    });
  },

  updateScenarioMeta: (scenarioId, patch) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      scenarios: ws.scenarios.map((s) =>
        s.id === scenarioId ? { ...s, ...patch } : s
      ),
    });
  },

  setStressConfig: (config) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      stressTest: {
        ...config,
        iterations: Math.min(10_000, Math.max(500, Math.round(config.iterations))),
      },
    });
  },

  resetStressConfig: () => {
    const { stressTest: _dropped, ...rest } = get().workspace;
    commitWorkspaceChange(set, get, rest);
  },

  regenerateScenarioSeed: (scenarioId) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      scenarios: ws.scenarios.map((s, idx) =>
        s.id === scenarioId
          ? { ...s, monteCarloSeed: generateDeterministicSeed(idx + 31) }
          : s
      ),
    });
  },

  updateScenarioStrategy: (scenarioId, patch) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      scenarios: ws.scenarios.map((s) =>
        s.id === scenarioId
          ? { ...s, strategy: { ...s.strategy, ...patch } }
          : s
      ),
    });
  },

  addScenario: () => {
    const ws = get().workspace;
    if (ws.scenarios.length >= 6) return;
    const { shortCode, colorKey } = getNextScenarioIdentity(ws.scenarios);
    const id = `tl-${Date.now().toString(36)}`;
    const nextScenario: TimelineScenario = {
      id,
      shortCode,
      name: `Jalur ${shortCode}: Skenario Baru`,
      description: 'Alternatif strategi baru untuk diuji.',
      colorKey,
      parentId: null,
      forkedAtMonth: null,
      monteCarloSeed: generateDeterministicSeed(ws.scenarios.length + 17),
      strategy: {
        incomePhaseMode: 'transition_at_month',
        gapMonths: 0,
        transitionStartMonth: Math.min(6, ws.snapshot.horizonMonths),
        targetNewSalary: Math.round(ws.snapshot.baseMonthlyIncome * 1.25),
        livingCostDeltaPct: 0,
      },
      events: [],
    };
    commitWorkspaceChange(
      set,
      get,
      {
        ...ws,
        isExampleData: false,
        scenarios: [...ws.scenarios, nextScenario],
      },
      { activeScenarioId: id }
    );
  },

  forkScenarioAtMonth: (parentId, month) => {
    const ws = get().workspace;
    if (ws.scenarios.length >= 6) return;
    const parent = ws.scenarios.find((s) => s.id === parentId);
    if (!parent) return;

    const forked = forkScenario(parent, ws.scenarios, month);
    commitWorkspaceChange(
      set,
      get,
      {
        ...ws,
        isExampleData: false,
        scenarios: [...ws.scenarios, forked],
      },
      { activeScenarioId: forked.id },
      { toastMessage: `Cabang baru "${forked.name}" dibuat`, toastTone: 'safe' }
    );
  },

  deleteScenario: (scenarioId) => {
    const ws = get().workspace;
    if (ws.scenarios.length <= 1) return;
    const target = ws.scenarios.find((s) => s.id === scenarioId);
    const remaining = ws.scenarios.filter((s) => s.id !== scenarioId);
    commitWorkspaceChange(
      set,
      get,
      {
        ...ws,
        isExampleData: false,
        scenarios: remaining,
      },
      undefined,
      {
        toastMessage: target ? `Jalur "${target.name}" dihapus (Ctrl+Z untuk batal)` : 'Jalur dihapus',
        toastTone: 'neutral',
      }
    );
  },

  addEvent: (scenarioId, event) => {
    const ws = get().workspace;
    const id = `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const fullEvent: TimelineEvent = { ...event, id };
    commitWorkspaceChange(
      set,
      get,
      {
        ...ws,
        isExampleData: false,
        scenarios: ws.scenarios.map((s) =>
          s.id === scenarioId ? { ...s, events: [...s.events, fullEvent] } : s
        ),
      },
      undefined,
      { toastMessage: `Event "${fullEvent.title}" ditambahkan`, toastTone: 'safe' }
    );
  },

  updateEvent: (scenarioId, eventId, patch) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      scenarios: ws.scenarios.map((s) =>
        s.id === scenarioId
          ? {
              ...s,
              events: s.events.map((ev) =>
                ev.id === eventId ? { ...ev, ...patch } : ev
              ),
            }
          : s
      ),
    });
  },

  removeEvent: (scenarioId, eventId) => {
    const ws = get().workspace;
    commitWorkspaceChange(set, get, {
      ...ws,
      isExampleData: false,
      scenarios: ws.scenarios.map((s) =>
        s.id === scenarioId
          ? { ...s, events: s.events.filter((ev) => ev.id !== eventId) }
          : s
      ),
    });
  },

  loadCareerPreset: () => {
    const preset = createCareerTransitionPreset();
    commitWorkspaceChange(
      set,
      get,
      preset,
      {
        activeScenarioId: preset.scenarios[1].id,
        referenceScenarioId: preset.scenarios[0].id,
        selectedMonth: 3,
        isPlaying: false,
      },
      { toastMessage: 'Studi kasus Transisi Karier dimuat', toastTone: 'neutral' }
    );
  },

  applyWorkspacePreset: (preset) => {
    commitWorkspaceChange(
      set,
      get,
      preset,
      {
        activeScenarioId: preset.scenarios[1]?.id ?? preset.scenarios[0].id,
        referenceScenarioId: preset.scenarios[0].id,
        selectedMonth: Math.min(3, preset.snapshot.horizonMonths),
        isPlaying: false,
      },
      { toastMessage: `Simulasi "${preset.title}" aktif`, toastTone: 'safe' }
    );
  },

  createNewBlankWorkspace: () => {
    const blank = createBlankWorkspacePreset();
    commitWorkspaceChange(
      set,
      get,
      blank,
      {
        activeScenarioId: blank.scenarios[1].id,
        referenceScenarioId: blank.scenarios[0].id,
        selectedMonth: 6,
        isPlaying: false,
      },
      { toastMessage: 'Workspace simulasi baru dibuat', toastTone: 'safe' }
    );
  },

  switchWorkspace: (workspaceId) => {
    const found = get().savedWorkspaces.find((w) => w.id === workspaceId);
    if (!found) return;
    commitWorkspaceChange(set, get, found, {
      activeScenarioId: found.scenarios[1]?.id ?? found.scenarios[0].id,
      referenceScenarioId: found.scenarios[0].id,
      selectedMonth: Math.min(3, found.snapshot.horizonMonths),
      isPlaying: false,
    });
  },

  deleteSavedWorkspace: (workspaceId) => {
    const saved = get().savedWorkspaces.filter((w) => w.id !== workspaceId);
    void deleteWorkspaceLocal(workspaceId);
    if (get().workspace.id === workspaceId) {
      const fallback = saved[0] ?? createCareerTransitionPreset();
      commitWorkspaceChange(set, get, fallback, {
        savedWorkspaces: saved.length > 0 ? saved : [fallback],
      });
    } else {
      set({ savedWorkspaces: saved });
    }
  },

  importWorkspaceData: (incoming) => {
    const uniqueWorkspace: ChronosWorkspace = {
      ...incoming,
      id: incoming.id || `ws-import-${Date.now().toString(36)}`,
    };
    commitWorkspaceChange(set, get, uniqueWorkspace, {
      activeScenarioId:
        uniqueWorkspace.scenarios[1]?.id ?? uniqueWorkspace.scenarios[0].id,
      referenceScenarioId: uniqueWorkspace.scenarios[0].id,
      selectedMonth: Math.min(3, uniqueWorkspace.snapshot.horizonMonths),
      isPlaying: false,
    });
  },

  discardUnreadableWorkspace: (id) => {
    void deleteWorkspaceLocal(id);
    set({ unreadableWorkspaces: get().unreadableWorkspaces.filter((w) => w.id !== id) });
  },
}));

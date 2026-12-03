import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createDemoState, SIMULATED_PULL_POOL } from '../data/demoSeed';
import { isoDate, parseQuickAdd } from '../lib/quickAdd';
import type {
  DayCheckin,
  LiveBridgeConfig,
  PluginId,
  Priority,
  Task,
  TaskStatus,
  ToastItem,
  ViewId,
  WorklogEntry,
  WorkStackState,
} from '../types';

const STORAGE_KEY = 'bitefoundry.workstack.web.v1';

function loadInitialState(): WorkStackState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkStackState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.tasks)) {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt or unavailable localStorage and fall back to fresh demo seed.
  }
  return createDemoState();
}

function nextId(prefix: string, existingIds: string[], pad = 4): string {
  let max = 0;
  for (const id of existingIds) {
    const m = /(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`;
}

export interface WorkStackContextValue {
  state: WorkStackState;
  toasts: ToastItem[];
  isPulling: boolean;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  setActiveView: (view: ViewId) => void;
  selectTask: (taskId: string | null) => void;
  toggleTheme: () => void;
  quickAddTask: (raw: string, defaultStatus?: TaskStatus) => Task | null;
  updateTask: (taskId: string, patch: Partial<Task>) => void;
  setTaskStatus: (taskId: string, status: TaskStatus) => void;
  togglePinnedFocus: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  convertInboxItem: (inboxId: string) => Task | null;
  dismissInboxItem: (inboxId: string) => void;
  restoreInboxItem: (inboxId: string) => void;
  pullPlugins: (pluginId?: PluginId) => Promise<number>;
  addWorklog: (text: string, options?: { taskId?: string | null; minutes?: number | null; kind?: WorklogEntry['kind'] }) => void;
  saveCheckin: (checkin: DayCheckin) => void;
  setKeyResultProgress: (objectiveId: string, krId: string, progress: number) => void;
  addObjective: (title: string, firstKrTitle: string, targetLabel: string) => void;
  addKeyResult: (objectiveId: string, title: string, targetLabel: string) => void;
  resetDemo: () => void;
  configureLiveBridge: (patch: Partial<LiveBridgeConfig>) => void;
  testLiveBridge: (baseUrl: string, token: string) => Promise<boolean>;
}

const WorkStackContext = createContext<WorkStackContextValue | null>(null);

function localTimestamp(now: Date = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${isoDate(now)}T${hh}:${mm}:${ss}`;
}

export function WorkStackProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkStackState>(loadInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isPulling, setIsPulling] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing contexts.
    }
  }, [state]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const setActiveView = useCallback((view: ViewId) => {
    setState((prev) => ({ ...prev, activeView: view }));
  }, []);

  const selectTask = useCallback((taskId: string | null) => {
    setState((prev) => ({ ...prev, selectedTaskId: taskId }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const quickAddTask = useCallback(
    (raw: string, defaultStatus: TaskStatus = 'ready'): Task | null => {
      const parsed = parseQuickAdd(raw);
      if (!parsed.title) return null;

      const nowIso = localTimestamp();
      const id = nextId(
        'T',
        stateRef.current.tasks.map((t) => t.id),
        4,
      );
      const task: Task = {
        id,
        title: parsed.title,
        status: defaultStatus,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        estimateMin: parsed.estimateMin,
        tags: parsed.tags,
        objectiveId: parsed.objectiveId,
        sourcePlugin: null,
        sourceRef: null,
        sourceUrl: null,
        blockedBy: [],
        detail: '',
        subtasks: [],
        pinnedFocus: parsed.priority === 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: null,
      };
      setState((prev) => ({
        ...prev,
        tasks: [task, ...prev.tasks],
        selectedTaskId: task.id,
      }));
      pushToast(`Added ${task.id} — ${task.title}`, 'success');
      return task;
    },
    [pushToast],
  );

  const updateTask = useCallback((taskId: string, patch: Partial<Task>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...patch, updatedAt: nowIso } : t)),
    }));
  }, []);

  const setTaskStatus = useCallback(
    (taskId: string, status: TaskStatus) => {
      const nowIso = localTimestamp();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status,
                updatedAt: nowIso,
                completedAt: status === 'done' ? nowIso : null,
              }
            : t,
        ),
      }));
      if (status === 'done') {
        pushToast(`Completed ${taskId}`, 'success');
      }
    },
    [pushToast],
  );

  const togglePinnedFocus = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, pinnedFocus: !t.pinnedFocus, updatedAt: new Date().toISOString() } : t,
      ),
    }));
  }, []);

  const deleteTask = useCallback(
    (taskId: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
        selectedTaskId: prev.selectedTaskId === taskId ? null : prev.selectedTaskId,
      }));
      pushToast(`Deleted ${taskId}`, 'info');
    },
    [pushToast],
  );

  const addSubtask = useCallback((taskId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: `ST-${Date.now().toString(36)}`, title: clean, done: false },
              ],
              updatedAt: new Date().toISOString(),
            }
          : t,
      ),
    }));
  }, []);

  const toggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
              updatedAt: new Date().toISOString(),
            }
          : t,
      ),
    }));
  }, []);

  const convertInboxItem = useCallback(
    (inboxId: string): Task | null => {
      const item = stateRef.current.inbox.find((i) => i.id === inboxId);
      if (!item) return null;
      const nowIso = localTimestamp();
      const id = nextId(
        'T',
        stateRef.current.tasks.map((t) => t.id),
        4,
      );
      const task: Task = {
        id,
        title: item.title,
        status: 'ready',
        priority: item.priorityHint,
        dueDate: isoDate(),
        estimateMin: 30,
        tags: [item.pluginId, 'inbox'],
        objectiveId: null,
        sourcePlugin: item.pluginId,
        sourceRef: item.externalRef,
        sourceUrl: item.url,
        blockedBy: [],
        detail: `## Imported from bitefoundry-${item.pluginId}\n${item.body ?? item.snippet}\n\n- **Sender**: ${item.sender}\n- **CLI Handoff**: \`bitefoundry-${item.pluginId} ${item.handoffArgs}\``,
        subtasks: [],
        pinnedFocus: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: null,
      };
      setState((prev) => ({
        ...prev,
        tasks: [task, ...prev.tasks],
        selectedTaskId: task.id,
        inbox: prev.inbox.map((i) =>
          i.id === inboxId ? { ...i, status: 'converted', convertedTaskId: task.id } : i,
        ),
      }));
      pushToast(`Converted to ${task.id}`, 'success');
      return task;
    },
    [pushToast],
  );

  const dismissInboxItem = useCallback(
    (inboxId: string) => {
      setState((prev) => ({
        ...prev,
        inbox: prev.inbox.map((i) => (i.id === inboxId ? { ...i, status: 'dismissed' } : i)),
      }));
      pushToast('Dismissed inbox item', 'info');
    },
    [pushToast],
  );

  const restoreInboxItem = useCallback((inboxId: string) => {
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((i) => (i.id === inboxId ? { ...i, status: 'unread' } : i)),
    }));
  }, []);

  const pullPlugins = useCallback(
    async (pluginId?: PluginId): Promise<number> => {
      setIsPulling(true);
      await new Promise((r) => window.setTimeout(r, 420));

      const snap = stateRef.current;
      const candidates = pluginId
        ? SIMULATED_PULL_POOL.filter((item) => item.pluginId === pluginId)
        : SIMULATED_PULL_POOL;
      const existingRefs = new Set(snap.inbox.map((i) => `${i.pluginId}:${i.externalRef}`));
      const fresh = candidates.filter((c) => !existingRefs.has(`${c.pluginId}:${c.externalRef}`));
      const toAdd = fresh.slice(0, pluginId ? 1 : 2).map((item, idx) => ({
        ...item,
        id: `IN-${200 + snap.inbox.length + idx}`,
        status: 'unread' as const,
        convertedTaskId: null,
      }));
      const inserted = toAdd.length;

      setState((prev) => ({
        ...prev,
        inbox: [...toAdd, ...prev.inbox],
        plugins: prev.plugins.map((p) => {
          if (pluginId && p.id !== pluginId) return p;
          const jitter = Math.floor(Math.random() * 45) - 15;
          return {
            ...p,
            lastPullMs: Math.max(18, (p.lastPullMs ?? 120) + jitter),
            lastPullAt: 'Just now',
          };
        }),
        pullPoolIndex: prev.pullPoolIndex + inserted,
      }));

      setIsPulling(false);
      if (inserted > 0) {
        pushToast(
          `Pulled ${inserted} new item${inserted > 1 ? 's' : ''} across ${pluginId ?? '9 plugins'}`,
          'success',
        );
      } else {
        pushToast(`All ${pluginId ?? '9 plugins'} are up to date`, 'info');
      }
      return inserted;
    },
    [pushToast],
  );

  const addWorklog = useCallback(
    (
      text: string,
      options?: { taskId?: string | null; minutes?: number | null; kind?: WorklogEntry['kind'] },
    ) => {
      const clean = text.trim();
      if (!clean) return;
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setState((prev) => ({
        ...prev,
        worklogs: [
          {
            id: `WL-${Date.now().toString(36)}`,
            date: isoDate(now),
            time,
            text: clean,
            taskId: options?.taskId ?? null,
            minutes: options?.minutes ?? null,
            kind: options?.kind ?? 'log',
          },
          ...prev.worklogs,
        ],
      }));
      pushToast('Worklog entry recorded', 'success');
    },
    [pushToast],
  );

  const saveCheckin = useCallback(
    (checkin: DayCheckin) => {
      setState((prev) => ({
        ...prev,
        checkins: {
          ...prev.checkins,
          [checkin.date]: checkin,
        },
      }));
      pushToast(`Saved check-in for ${checkin.date}`, 'success');
    },
    [pushToast],
  );

  const setKeyResultProgress = useCallback((objectiveId: string, krId: string, progress: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    setState((prev) => ({
      ...prev,
      objectives: prev.objectives.map((o) =>
        o.id === objectiveId
          ? {
              ...o,
              keyResults: o.keyResults.map((kr) => (kr.id === krId ? { ...kr, progress: clamped } : kr)),
            }
          : o,
      ),
    }));
  }, []);

  const addObjective = useCallback(
    (title: string, firstKrTitle: string, targetLabel: string) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const now = new Date();
      const quarter = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
      setState((prev) => {
        const id = nextId(
          'O',
          prev.objectives.map((o) => o.id),
          3,
        );
        const krTitle = firstKrTitle.trim();
        return {
          ...prev,
          objectives: [
            ...prev.objectives,
            {
              id,
              quarter,
              title: cleanTitle,
              keyResults: krTitle
                ? [
                    {
                      id: `KR-${Date.now().toString(36)}`,
                      title: krTitle,
                      targetLabel: targetLabel.trim() || '100%',
                      progress: 0,
                    },
                  ]
                : [],
            },
          ],
        };
      });
      pushToast('Objective created', 'success');
    },
    [pushToast],
  );

  const addKeyResult = useCallback(
    (objectiveId: string, title: string, targetLabel: string) => {
      const clean = title.trim();
      if (!clean) return;
      setState((prev) => ({
        ...prev,
        objectives: prev.objectives.map((o) =>
          o.id === objectiveId
            ? {
                ...o,
                keyResults: [
                  ...o.keyResults,
                  {
                    id: `KR-${Date.now().toString(36)}`,
                    title: clean,
                    targetLabel: targetLabel.trim() || '100%',
                    progress: 0,
                  },
                ],
              }
            : o,
        ),
      }));
      pushToast('Key result added', 'success');
    },
    [pushToast],
  );

  const resetDemo = useCallback(() => {
    const fresh = createDemoState();
    setState((prev) => ({ ...fresh, theme: prev.theme }));
    pushToast('Demo workspace reset to clean seed', 'info');
  }, [pushToast]);

  const configureLiveBridge = useCallback((patch: Partial<LiveBridgeConfig>) => {
    setState((prev) => ({
      ...prev,
      liveBridge: { ...prev.liveBridge, ...patch },
    }));
  }, []);

  const testLiveBridge = useCallback(
    async (baseUrl: string, token: string): Promise<boolean> => {
      const clean = baseUrl.trim().replace(/\/+$/, '');
      if (!clean) return false;
      try {
        const res = await fetch('/api/bridge/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl: clean, token: token.trim() }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          error?: string;
          tasks?: Array<{
            id: string;
            title: string;
            detail?: string;
            status: string;
            priority: number | string;
            due?: string | null;
            due_date?: string | null;
            estimate_minutes?: number | null;
            estimate_min?: number | null;
            tags?: string[];
            source_plugin?: string | null;
            source_ref?: string | null;
            source_url?: string | null;
            created_at?: string;
            updated_at?: string;
            completed_at?: string | null;
          }>;
          inbox?: Array<{
            id: string;
            plugin_id: string;
            source_ref: string;
            source_url?: string | null;
            title: string;
            summary?: string;
            status?: string;
            linked_task_id?: string | null;
            fetched_at?: string;
          }>;
          plugins?: Array<{
            manifest?: { id?: string; tui?: { command?: string[] } };
            installed?: boolean;
          }>;
        };
        if (!res.ok || !data.ok) {
          setState((prev) => ({
            ...prev,
            liveBridge: {
              ...prev.liveBridge,
              baseUrl: clean,
              token: token.trim(),
              status: 'error',
              lastError: data.error ?? `HTTP ${res.status}`,
            },
          }));
          pushToast(data.error ?? 'Failed to reach WorkStack API', 'error');
          return false;
        }

        const parsePriority = (raw: number | string): Priority => {
          if (typeof raw === 'number' && [0, 1, 2, 3].includes(raw)) return raw as Priority;
          const s = String(raw).trim().toUpperCase().replace(/^P/, '');
          const n = Number(s);
          return ([0, 1, 2, 3].includes(n) ? n : 2) as Priority;
        };
        const parseStatus = (raw: string): TaskStatus => {
          const s = raw.trim().toLowerCase();
          if (s === 'inbox' || s === 'ready' || s === 'started' || s === 'done') return s;
          if (s === 'open') return 'ready';
          if (s === 'dropped') return 'done';
          return 'ready';
        };
        const knownPlugins = new Set<PluginId>([
          'teams',
          'outlook',
          'obsidian',
          'linear',
          'atlassian',
          'notion',
          'onenote',
          'sharepoint',
          'gdocs',
        ]);

        setState((prev) => {
          const importedTasks: Task[] | null = Array.isArray(data.tasks) && data.tasks.length > 0
            ? data.tasks.map((t) => {
                const status = parseStatus(t.status);
                const priority = parsePriority(t.priority);
                return {
                  id: t.id,
                  title: t.title,
                  status,
                  priority,
                  dueDate: t.due ?? t.due_date ?? null,
                  estimateMin: t.estimate_minutes ?? t.estimate_min ?? null,
                  tags: Array.isArray(t.tags) ? t.tags : [],
                  objectiveId: null,
                  sourcePlugin:
                    t.source_plugin && knownPlugins.has(t.source_plugin as PluginId)
                      ? (t.source_plugin as PluginId)
                      : null,
                  sourceRef: t.source_ref ?? null,
                  sourceUrl: t.source_url ?? null,
                  blockedBy: [],
                  detail: t.detail ?? '',
                  subtasks: [],
                  pinnedFocus: priority === 0,
                  createdAt: t.created_at ?? localTimestamp(),
                  updatedAt: t.updated_at ?? localTimestamp(),
                  completedAt: t.completed_at ?? (status === 'done' ? localTimestamp() : null),
                };
              })
            : null;
          const importedInbox = Array.isArray(data.inbox) && data.inbox.length > 0
            ? data.inbox
                .filter((i) => knownPlugins.has(i.plugin_id as PluginId))
                .map((i) => {
                  const st = (i.status ?? 'inbox').toLowerCase();
                  const status =
                    st === 'dismissed'
                      ? ('dismissed' as const)
                      : st === 'converted' || st === 'linked'
                        ? ('converted' as const)
                        : ('unread' as const);
                  const summary = i.summary?.trim() || 'Fetched from live WorkStack daemon.';
                  return {
                    id: i.id,
                    pluginId: i.plugin_id as PluginId,
                    externalRef: i.source_ref,
                    title: i.title,
                    snippet: summary,
                    body: summary,
                    sender: `bitefoundry-${i.plugin_id}`,
                    receivedAt: i.fetched_at ? i.fetched_at.slice(0, 16).replace('T', ' ') : 'Live',
                    priorityHint: 2 as Priority,
                    url: i.source_url ?? null,
                    handoffArgs: i.source_ref,
                    status,
                    convertedTaskId: i.linked_task_id ?? null,
                  };
                })
            : null;
          const livePlugins = Array.isArray(data.plugins) && data.plugins.length > 0
            ? prev.plugins.map((p) => {
                const match = data.plugins?.find((lp) => lp.manifest?.id === p.id);
                if (!match) return p;
                const tuiCmd = match.manifest?.tui?.command?.join(' ');
                return {
                  ...p,
                  installed: match.installed ?? p.installed,
                  handoffCommand: tuiCmd || p.handoffCommand,
                };
              })
            : prev.plugins;
          return {
            ...prev,
            tasks: importedTasks ?? prev.tasks,
            inbox: importedInbox && importedInbox.length > 0 ? importedInbox : prev.inbox,
            plugins: livePlugins,
            liveBridge: {
              enabled: true,
              baseUrl: clean,
              token: token.trim(),
              status: 'connected',
              lastSyncAt: localTimestamp(),
              lastError: null,
            },
          };
        });
        pushToast(`Connected to live WorkStack API (${clean})`, 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        setState((prev) => ({
          ...prev,
          liveBridge: {
            ...prev.liveBridge,
            baseUrl: clean,
            token: token.trim(),
            status: 'error',
            lastError: msg,
          },
        }));
        pushToast(`Bridge error: ${msg}`, 'error');
        return false;
      }
    },
    [pushToast],
  );

  const value = useMemo<WorkStackContextValue>(
    () => ({
      state,
      toasts,
      isPulling,
      pushToast,
      setActiveView,
      selectTask,
      toggleTheme,
      quickAddTask,
      updateTask,
      setTaskStatus,
      togglePinnedFocus,
      deleteTask,
      addSubtask,
      toggleSubtask,
      convertInboxItem,
      dismissInboxItem,
      restoreInboxItem,
      pullPlugins,
      addWorklog,
      saveCheckin,
      setKeyResultProgress,
      addObjective,
      addKeyResult,
      resetDemo,
      configureLiveBridge,
      testLiveBridge,
    }),
    [
      state,
      toasts,
      isPulling,
      pushToast,
      setActiveView,
      selectTask,
      toggleTheme,
      quickAddTask,
      updateTask,
      setTaskStatus,
      togglePinnedFocus,
      deleteTask,
      addSubtask,
      toggleSubtask,
      convertInboxItem,
      dismissInboxItem,
      restoreInboxItem,
      pullPlugins,
      addWorklog,
      saveCheckin,
      setKeyResultProgress,
      addObjective,
      addKeyResult,
      resetDemo,
      configureLiveBridge,
      testLiveBridge,
    ],
  );

  return <WorkStackContext.Provider value={value}>{children}</WorkStackContext.Provider>;
}

export function useWorkStack(): WorkStackContextValue {
  const ctx = useContext(WorkStackContext);
  if (!ctx) {
    throw new Error('useWorkStack must be used inside WorkStackProvider');
  }
  return ctx;
}

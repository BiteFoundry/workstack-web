export type ViewId = 'focus' | 'board' | 'inbox' | 'review' | 'objectives';

export type TaskStatus = 'inbox' | 'ready' | 'started' | 'done';

export type Priority = 0 | 1 | 2 | 3;

export type PluginId =
  | 'teams'
  | 'outlook'
  | 'obsidian'
  | 'linear'
  | 'atlassian'
  | 'notion'
  | 'onenote'
  | 'sharepoint'
  | 'gdocs';

export interface PluginApp {
  id: PluginId;
  name: string;
  binary: string;
  category: 'Comms' | 'Issues' | 'Knowledge';
  color: string;
  pullCommand: string;
  handoffCommand: string;
  installed: boolean;
  lastPullMs: number | null;
  lastPullAt: string | null;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null; // YYYY-MM-DD
  estimateMin: number | null;
  tags: string[];
  objectiveId: string | null;
  sourcePlugin: PluginId | null;
  sourceRef: string | null;
  sourceUrl: string | null;
  blockedBy: string[];
  detail: string;
  subtasks: Subtask[];
  pinnedFocus: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface KeyResult {
  id: string;
  title: string;
  targetLabel: string;
  progress: number; // 0..100
}

export interface Objective {
  id: string;
  quarter: string;
  title: string;
  keyResults: KeyResult[];
}

export type InboxItemStatus = 'unread' | 'converted' | 'dismissed';

export interface InboxItem {
  id: string;
  pluginId: PluginId;
  externalRef: string;
  title: string;
  snippet: string;
  body?: string;
  sender: string;
  receivedAt: string;
  priorityHint: Priority;
  url: string | null;
  handoffArgs: string;
  status: InboxItemStatus;
  convertedTaskId: string | null;
}

export interface WorklogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  text: string;
  taskId: string | null;
  minutes: number | null;
  kind: 'log' | 'checkpoint' | 'handoff';
}

export interface DayCheckin {
  date: string; // YYYY-MM-DD
  energy: 1 | 2 | 3 | 4 | 5;
  topWin: string;
  blocker: string;
  planNote: string;
}

export interface LiveBridgeConfig {
  enabled: boolean;
  baseUrl: string;
  token: string;
  status: 'disconnected' | 'connected' | 'error';
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'error';
}

export interface WorkStackState {
  version: number;
  workspaceName: string;
  theme: 'dark' | 'light';
  activeView: ViewId;
  selectedTaskId: string | null;
  tasks: Task[];
  objectives: Objective[];
  inbox: InboxItem[];
  plugins: PluginApp[];
  worklogs: WorklogEntry[];
  checkins: Record<string, DayCheckin>;
  pullPoolIndex: number;
  liveBridge: LiveBridgeConfig;
}

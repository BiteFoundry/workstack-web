import { Calendar, CheckCircle2, Circle, CircleDot, Inbox } from 'lucide-react';
import { BUILTIN_PLUGINS } from '../data/demoSeed';
import { isoDate } from '../lib/quickAdd';
import type { PluginId, Priority, TaskStatus } from '../types';

const PRIORITY_META: Record<Priority, { label: string; cls: string }> = {
  0: {
    label: 'P0',
    cls: 'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/30 font-semibold',
  },
  1: {
    label: 'P1',
    cls: 'bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning)]/30 font-semibold',
  },
  2: {
    label: 'P2',
    cls: 'bg-[var(--info-soft)] text-[var(--info)] border border-[var(--info)]/25 font-medium',
  },
  3: {
    label: 'P3',
    cls: 'bg-[var(--bg-hover)] text-[var(--fg-muted)] border border-[var(--border-subtle)] font-medium',
  },
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] leading-none font-mono tabular-nums ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export function StatusIcon({ status, className = 'w-4 h-4' }: { status: TaskStatus; className?: string }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 className={`${className} text-[var(--accent)]`} strokeWidth={1.75} />;
    case 'started':
      return <CircleDot className={`${className} text-[var(--warning)]`} strokeWidth={1.75} />;
    case 'inbox':
      return <Inbox className={`${className} text-[var(--fg-muted)]`} strokeWidth={1.75} />;
    case 'ready':
    default:
      return <Circle className={`${className} text-[var(--fg-muted)]`} strokeWidth={1.75} />;
  }
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const labels: Record<TaskStatus, string> = {
    inbox: 'Inbox',
    ready: 'Ready',
    started: 'Started',
    done: 'Done',
  };
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-hover)] text-[var(--fg-secondary)] border border-[var(--border-subtle)]">
      <StatusIcon status={status} className="w-3 h-3" />
      {labels[status]}
    </span>
  );
}

export function PluginBadge({ pluginId, compact = false }: { pluginId: PluginId; compact?: boolean }) {
  const plugin = BUILTIN_PLUGINS.find((p) => p.id === pluginId);
  if (!plugin) return null;
  return (
    <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[11px] font-medium bg-[var(--bg-hover)] text-[var(--fg-secondary)] border border-[var(--border-subtle)] whitespace-nowrap">
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: plugin.color }}
        aria-hidden="true"
      />
      <span>{compact ? plugin.name : plugin.name}</span>
    </span>
  );
}

export function DueBadge({ dueDate }: { dueDate: string | null }) {
  if (!dueDate) return null;
  const today = isoDate();
  const isOverdue = dueDate < today;
  const isToday = dueDate === today;

  const cls = isOverdue
    ? 'text-[var(--danger)] bg-[var(--danger-soft)] border-[var(--danger)]/30'
    : isToday
      ? 'text-[var(--accent)] bg-[var(--accent-soft)] border-[var(--accent-border)]'
      : 'text-[var(--fg-muted)] bg-transparent border-[var(--border-subtle)]';

  const label = isToday ? 'Today' : dueDate.slice(5);

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums border ${cls}`}
      title={`Due ${dueDate}`}
    >
      <Calendar className="w-3 h-3" strokeWidth={1.75} />
      {label}
    </span>
  );
}

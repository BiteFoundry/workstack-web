import { useMemo, useState, type FormEvent } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { PriorityBadge, StatusIcon } from '../components/Badges';
import { objectiveProgress } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { KeyResult, Objective, Task, TaskStatus } from '../types';

const INPUT =
  'h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] focus-visible:outline-none';
const LABEL = 'block text-[12px] font-medium text-[var(--fg-secondary)]';
const BTN_PRIMARY =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--ink-btn)] px-3 text-[13px] font-medium text-[var(--ink-btn-fg)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[var(--ink-btn)] disabled:active:translate-y-0';
const BTN_GHOST =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]';
const BTN_SECONDARY =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-3 text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)] aria-expanded:bg-[var(--bg-hover)] aria-expanded:text-[var(--fg-primary)]';
const SECTION_TITLE = 'flex items-baseline gap-2 text-[13px] font-semibold text-[var(--fg-primary)]';

const STATUS_ORDER: Record<TaskStatus, number> = { started: 0, ready: 1, inbox: 2, done: 3 };

function currentQuarter(now: Date = new Date()): string {
  return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** Crisp 6px emerald bar. Rendered with spans so it can sit inside a button. */
export function ProgressBar({ value, label, className = '' }: { value: number; label: string; className?: string }) {
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={`block h-1.5 overflow-hidden rounded-full bg-[var(--bg-hover)] ${className}`}
    >
      <span
        className="block h-full rounded-full bg-[var(--accent)] transition-[width] duration-200 ease-out"
        style={{ width: `${value}%` }}
      />
    </span>
  );
}

function NewObjectiveForm({
  onCreate,
  onClose,
}: {
  onCreate: (title: string, firstKrTitle: string, targetLabel: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [krTitle, setKrTitle] = useState('');
  const [target, setTarget] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate(title, krTitle, target);
    onClose();
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      aria-label="New objective"
      className="ws-enter space-y-3 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4"
    >
      <div>
        <label htmlFor="new-objective-title" className={LABEL}>
          Objective
        </label>
        <input
          id="new-objective-title"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Make weekly planning take under 15 minutes"
          className={`${INPUT} mt-1.5 w-full`}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div>
          <label htmlFor="new-objective-kr" className={LABEL}>
            First key result <span className="font-normal text-[var(--fg-muted)]">optional</span>
          </label>
          <input
            id="new-objective-kr"
            value={krTitle}
            onChange={(e) => setKrTitle(e.target.value)}
            placeholder="e.g. Weekly review done by Friday 17:00"
            className={`${INPUT} mt-1.5 w-full`}
          />
        </div>
        <div>
          <label htmlFor="new-objective-target" className={LABEL}>
            Target
          </label>
          <input
            id="new-objective-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="100%"
            className={`${INPUT} mt-1.5 w-full font-mono`}
          />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onClose} className={BTN_GHOST}>
          Cancel
        </button>
        <button type="submit" disabled={!title.trim()} className={BTN_PRIMARY}>
          Create Objective
        </button>
      </div>
    </form>
  );
}

function KeyResultRow({ kr, onChange }: { kr: KeyResult; onChange: (value: number) => void }) {
  const complete = kr.progress >= 100;
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-5 text-[var(--fg-primary)]">{kr.title}</p>
        <p className="mt-0.5 text-[12px] text-[var(--fg-secondary)]">
          Target <span className="font-mono text-[11px]">{kr.targetLabel}</span>
        </p>
      </div>
      <div className="flex items-center gap-3 sm:w-64">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={kr.progress}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={`${kr.title} progress`}
          aria-valuetext={`${kr.progress}%`}
          className="min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
        />
        <output
          className={`w-10 shrink-0 text-right text-[13px] font-medium tabular-nums ${complete ? 'text-[var(--accent)]' : 'text-[var(--fg-primary)]'}`}
        >
          {kr.progress}%
        </output>
      </div>
    </li>
  );
}

function AddKeyResultForm({ onAdd }: { onAdd: (title: string, targetLabel: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');

  const close = () => {
    setOpen(false);
    setTitle('');
    setTarget('');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-ml-2 mt-1.5 inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-[var(--fg-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
        Add Key Result
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd(title, target);
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
      className="mt-2 flex flex-wrap items-center gap-2"
    >
      <input
        autoFocus
        aria-label="Key result title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="e.g. Pull latency p95 under 200ms"
        className={`${INPUT} min-w-[14rem] flex-1`}
      />
      <input
        aria-label="Target label"
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        placeholder="Target"
        className={`${INPUT} w-32 font-mono`}
      />
      <button type="submit" disabled={!title.trim()} className={BTN_PRIMARY}>
        Add
      </button>
      <button type="button" onClick={close} className={BTN_GHOST}>
        Cancel
      </button>
    </form>
  );
}

function ObjectiveCard({
  objective,
  linked,
  expanded,
  quarter,
  selectedTaskId,
  onToggle,
  onProgress,
  onAddKeyResult,
  onSelectTask,
}: {
  objective: Objective;
  linked: Task[];
  expanded: boolean;
  quarter: string;
  selectedTaskId: string | null;
  onToggle: () => void;
  onProgress: (krId: string, value: number) => void;
  onAddKeyResult: (title: string, targetLabel: string) => void;
  onSelectTask: (taskId: string) => void;
}) {
  const pct = objectiveProgress(objective);
  const doneCount = linked.filter((t) => t.status === 'done').length;
  const bodyId = `objective-${objective.id}-body`;

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={bodyId}
        className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-hover)]/50 ${expanded ? 'rounded-t-lg' : 'rounded-lg'}`}
      >
        <ChevronRight
          className={`mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-secondary)] transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
          strokeWidth={1.75}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="shrink-0 font-mono text-[12px] text-[var(--fg-secondary)]">{objective.id}</span>
            <span className="truncate text-[14px] font-semibold text-[var(--fg-primary)]">{objective.title}</span>
            {objective.quarter !== quarter && (
              <span className="shrink-0 font-mono text-[11px] text-[var(--fg-muted)]">{objective.quarter}</span>
            )}
          </span>
          <span className="mt-2.5 flex items-center gap-3">
            <ProgressBar value={pct} label={`${objective.id} progress`} className="min-w-0 flex-1" />
            <span className="w-10 shrink-0 text-right text-[13px] font-semibold tabular-nums text-[var(--fg-primary)]">
              {pct}%
            </span>
          </span>
          <span className="mt-1.5 block text-[12px] tabular-nums text-[var(--fg-secondary)]">
            {plural(objective.keyResults.length, 'key result')} · {plural(linked.length, 'linked task')}
            {linked.length > 0 && `, ${doneCount} done`}
          </span>
        </span>
      </button>

      {expanded && (
        <div id={bodyId} className="border-t border-[var(--border-subtle)]">
          <div className="px-4 py-3 sm:pl-11">
            <h3 className={SECTION_TITLE}>Key Results</h3>
            {objective.keyResults.length === 0 ? (
              <p className="py-2 text-[13px] text-[var(--fg-secondary)]">
                No key results yet. Add one to start tracking progress on this objective.
              </p>
            ) : (
              <ul className="mt-1 divide-y divide-[var(--border-subtle)]">
                {objective.keyResults.map((kr) => (
                  <KeyResultRow key={kr.id} kr={kr} onChange={(value) => onProgress(kr.id, value)} />
                ))}
              </ul>
            )}
            <AddKeyResultForm onAdd={onAddKeyResult} />
          </div>

          <div className="border-t border-[var(--border-subtle)] px-4 py-3 sm:pl-11">
            <h3 className={SECTION_TITLE}>
              Linked Tasks
              <span className="text-[12px] font-normal tabular-nums text-[var(--fg-secondary)]">{linked.length}</span>
            </h3>
            {linked.length === 0 ? (
              <p className="py-2 text-[13px] text-[var(--fg-secondary)]">
                No tasks linked yet. Add{' '}
                <code className="rounded bg-[var(--bg-hover)] px-1 py-0.5 font-mono text-[12px] text-[var(--fg-primary)]">
                  ^{objective.id}
                </code>{' '}
                to a Quick-Add line to link one.
              </p>
            ) : (
              <ul className="-mx-2 mt-1.5">
                {linked.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      aria-current={task.id === selectedTaskId ? 'true' : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${task.id === selectedTaskId ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'}`}
                    >
                      <StatusIcon status={task.status} className="h-4 w-4 shrink-0" />
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
                      <span
                        className={`min-w-0 flex-1 truncate text-[13px] ${task.status === 'done' ? 'text-[var(--fg-secondary)]' : 'text-[var(--fg-primary)]'}`}
                      >
                        {task.title}
                      </span>
                      <PriorityBadge priority={task.priority} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function ObjectivesView() {
  const { state, addObjective, addKeyResult, setKeyResultProgress, selectTask } = useWorkStack();
  const { objectives, tasks, selectedTaskId } = state;
  const [creating, setCreating] = useState(false);
  // Track collapsed rather than expanded so new objectives open with their sliders visible.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const quarter = currentQuarter();

  const tasksByObjective = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.objectiveId) continue;
      const list = map.get(task.objectiveId) ?? [];
      list.push(task);
      map.set(task.objectiveId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.priority - b.priority || a.id.localeCompare(b.id));
    }
    return map;
  }, [tasks]);

  const allKeyResults = objectives.flatMap((o) => o.keyResults);
  const overall =
    allKeyResults.length === 0
      ? 0
      : Math.round(allKeyResults.reduce((acc, kr) => acc + kr.progress, 0) / allKeyResults.length);

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 lg:p-6">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="font-display text-[34px] leading-none text-[var(--fg-primary)]">Objectives</h1>
          <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--fg-secondary)]">
            {quarter}
          </span>
          <span
            className="text-[13px] text-[var(--fg-secondary)]"
            title="Average of every key result, so each key result carries equal weight"
          >
            Overall{' '}
            <span className="font-semibold tabular-nums text-[var(--fg-primary)]">{overall}%</span>
            <span className="tabular-nums"> · {plural(allKeyResults.length, 'key result')}</span>
          </span>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            aria-expanded={creating}
            className={`${BTN_SECONDARY} ml-auto`}
          >
            <Plus
              className={`h-4 w-4 transition-transform duration-150 ${creating ? 'rotate-45' : ''}`}
              strokeWidth={1.75}
            />
            New Objective
          </button>
        </header>

        {creating && <NewObjectiveForm onCreate={addObjective} onClose={() => setCreating(false)} />}

        {objectives.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-strong)] px-6 py-10 text-center">
            <p className="text-[14px] font-medium text-[var(--fg-primary)]">No objectives for {quarter} yet</p>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[var(--fg-secondary)]">
              Create one with New Objective. Key results get progress sliders, and tasks link to an objective with{' '}
              <code className="font-mono text-[12px]">^O-001</code> in Quick-Add.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {objectives.map((objective) => (
              <ObjectiveCard
                key={objective.id}
                objective={objective}
                linked={tasksByObjective.get(objective.id) ?? []}
                expanded={!collapsed.has(objective.id)}
                quarter={quarter}
                selectedTaskId={selectedTaskId}
                onToggle={() => toggle(objective.id)}
                onProgress={(krId, value) => setKeyResultProgress(objective.id, krId, value)}
                onAddKeyResult={(title, target) => addKeyResult(objective.id, title, target)}
                onSelectTask={selectTask}
              />
            ))}
          </div>
        )}
    </div>
  );
}

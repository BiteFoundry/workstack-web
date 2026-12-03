import { useState } from 'react';
import { Ban, ChevronRight, CircleCheck, Clock, ListChecks, LoaderCircle, Plus, RefreshCw, Star } from 'lucide-react';
import { DueBadge, PluginBadge, PriorityBadge, StatusIcon } from '../components/Badges';
import { computeFocusBuckets, formatEstimate } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { Task } from '../types';

function StatusToggle({ task }: { task: Task }) {
  const { setTaskStatus } = useWorkStack();
  const done = task.status === 'done';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setTaskStatus(task.id, done ? 'ready' : 'done');
      }}
      aria-label={done ? `Reopen ${task.id}` : `Complete ${task.id}`}
      className="group/check grid place-items-center w-6 h-6 shrink-0 rounded-full transition-colors duration-150 hover:bg-[var(--bg-active)] active:scale-95"
    >
      {done ? (
        <StatusIcon status="done" />
      ) : (
        <>
          <span className="group-hover/check:hidden">
            <StatusIcon status={task.status} />
          </span>
          <CircleCheck className="hidden group-hover/check:block w-4 h-4 text-[var(--accent)]" strokeWidth={1.85} />
        </>
      )}
    </button>
  );
}

function PinToggle({ task, alwaysVisible }: { task: Task; alwaysVisible?: boolean }) {
  const { togglePinnedFocus } = useWorkStack();
  const pinned = task.pinnedFocus;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        togglePinnedFocus(task.id);
      }}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${task.id} from Focus` : `Pin ${task.id} to Focus`}
      title={pinned ? 'Unpin from Focus' : 'Pin to Focus'}
      className={`grid place-items-center w-7 h-7 shrink-0 rounded-lg transition-[color,background-color,opacity] duration-150 hover:bg-[var(--bg-hover)] focus-visible:opacity-100 ${
        pinned
          ? 'text-[var(--accent)]'
          : `text-[var(--fg-muted)] hover:text-[var(--fg-primary)] ${alwaysVisible ? '' : 'md:opacity-0 md:group-hover:opacity-100'}`
      }`}
    >
      <Star className={`w-3.5 h-3.5 ${pinned ? 'fill-current' : ''}`} strokeWidth={1.85} />
    </button>
  );
}

function Estimate({ minutes }: { minutes: number | null }) {
  if (!minutes) return null;
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">
      <Clock className="w-3 h-3" strokeWidth={1.75} />
      {formatEstimate(minutes)}
    </span>
  );
}

function TaskRow({ task, selected }: { task: Task; selected: boolean }) {
  const { selectTask } = useWorkStack();
  const done = task.status === 'done';
  return (
    <li
      onClick={() => selectTask(task.id)}
      className={`group flex items-center gap-2.5 min-h-[46px] px-3.5 py-2 cursor-pointer transition-colors duration-150 ${
        selected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
      }`}
    >
      <StatusToggle task={task} />
      <span className="hidden sm:block w-[54px] shrink-0 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
      <button
        type="button"
        className={`flex-1 min-w-0 truncate text-left text-[13.5px] font-medium focus-visible:outline-offset-2 ${
          done ? 'line-through text-[var(--fg-muted)]' : 'text-[var(--fg-primary)]'
        }`}
      >
        {task.title}
      </button>
      {task.blockedBy.length > 0 && (
        <span
          title={`Blocked by ${task.blockedBy.join(', ')}`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] leading-none font-medium bg-[var(--warning-soft)] text-[var(--warning)]"
        >
          <Ban className="w-3 h-3" strokeWidth={2} />
          Blocked
        </span>
      )}
      <span className="hidden xl:flex gap-1.5 font-mono text-[11px] text-[var(--fg-muted)]">
        {task.tags.slice(0, 2).map((tag) => (
          <span key={tag}>#{tag}</span>
        ))}
      </span>
      <PriorityBadge priority={task.priority} />
      <DueBadge dueDate={task.dueDate} />
      {task.sourcePlugin && (
        <span className="hidden md:inline-flex">
          <PluginBadge pluginId={task.sourcePlugin} />
        </span>
      )}
      <PinToggle task={task} />
    </li>
  );
}

function TaskGroup({ title, tasks, selectedId, danger }: { title: string; tasks: Task[]; selectedId: string | null; danger?: boolean }) {
  if (tasks.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]">
        <span>{title}</span>
        <span
          className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
            danger ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--bg-active)] text-[var(--fg-secondary)]'
          }`}
        >
          {tasks.length}
        </span>
      </h2>
      <ul className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] divide-y divide-[var(--border-subtle)]">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} selected={t.id === selectedId} />
        ))}
      </ul>
    </section>
  );
}

export function FocusView({ onFocusQuickAdd }: { onFocusQuickAdd: () => void }) {
  const { state, selectTask, pullPlugins, isPulling } = useWorkStack();
  const [showCompleted, setShowCompleted] = useState(false);
  const buckets = computeFocusBuckets(state.tasks);
  const openCount = state.tasks.filter((t) => t.status !== 'done').length;
  const selectedId = state.selectedTaskId;
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-7 py-7 space-y-8">
      <header className="flex flex-wrap items-end gap-x-5 gap-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[12px] font-medium text-[var(--fg-muted)]">{today}</p>
          <h1 className="mt-0.5 font-display text-[36px] leading-none text-[var(--fg-primary)]">Focus</h1>
        </div>
        <div className="flex items-center gap-4 pb-1 text-[13px] tabular-nums text-[var(--fg-muted)]">
          <span>
            <strong className="font-semibold text-[var(--fg-primary)]">{openCount}</strong> open
          </span>
          <span className="h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-[var(--accent)]">{buckets.completedToday.length}</strong> done today
          </span>
        </div>
        <button
          type="button"
          onClick={onFocusQuickAdd}
          className="ml-auto hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--ink-btn)] text-[13px] font-medium text-[var(--ink-btn-fg)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          New task
        </button>
      </header>

      {openCount === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-16 text-center shadow-[var(--shadow-card)]">
          <CircleCheck className="w-8 h-8 text-[var(--accent)]" strokeWidth={1.5} />
          <h2 className="mt-3 font-display text-[26px] text-[var(--fg-primary)]">Every task is done</h2>
          <p className="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-[var(--fg-secondary)]">
            Capture the next thing with the Quick-Add bar, or pull fresh items from your connected apps into the Inbox.
          </p>
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={onFocusQuickAdd}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-medium bg-[var(--ink-btn)] text-[var(--ink-btn-fg)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              Add task
            </button>
            <button
              type="button"
              onClick={() => void pullPlugins()}
              disabled={isPulling}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] disabled:opacity-50"
            >
              {isPulling ? <LoaderCircle className="w-4 h-4 animate-spin" strokeWidth={1.75} /> : <RefreshCw className="w-4 h-4" strokeWidth={1.75} />}
              Pull plugins
            </button>
          </div>
        </div>
      ) : (
        <>
          <section aria-labelledby="top3" className="space-y-3">
            <div className="flex items-baseline justify-between px-1">
              <h2 id="top3" className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                Top 3 Priorities
              </h2>
              <span className="text-[12px] text-[var(--fg-muted)]">Pinned first · overdue · due today</span>
            </div>
            <ol className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
              {[0, 1, 2].map((slot) => {
                const task = buckets.topThree[slot];
                const slotLabel = `0${slot + 1}`;
                if (!task)
                  return (
                    <li
                      key={slot}
                      className="flex flex-col justify-between rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 p-4 min-h-[148px]"
                    >
                      <span className="font-display text-[22px] leading-none text-[var(--fg-muted)]">{slotLabel}</span>
                      <p className="text-[13px] text-[var(--fg-muted)]">Open focus slot. Star a task below to pin it here.</p>
                    </li>
                  );
                const selected = task.id === selectedId;
                const doneSubtasks = task.subtasks.filter((s) => s.done).length;
                return (
                  <li
                    key={task.id}
                    onClick={() => selectTask(task.id)}
                    className={`group flex flex-col justify-between rounded-xl border bg-[var(--bg-surface)] p-4 min-h-[148px] cursor-pointer transition-[border-color,box-shadow,transform] duration-150 ${
                      selected
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent-border)] shadow-[var(--shadow-card-hover)]'
                        : 'border-[var(--border-subtle)] shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-[22px] leading-none text-[var(--fg-muted)]">{slotLabel}</span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
                        <span className="ml-auto flex items-center gap-0.5">
                          <StatusToggle task={task} />
                          <PinToggle task={task} alwaysVisible />
                        </span>
                      </div>
                      <button
                        type="button"
                        className="mt-2.5 block w-full text-left text-[14.5px] font-semibold leading-snug text-[var(--fg-primary)] line-clamp-2 [text-wrap:pretty] focus-visible:outline-offset-2"
                      >
                        {task.title}
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3 border-t border-[var(--border-subtle)]">
                      <PriorityBadge priority={task.priority} />
                      <DueBadge dueDate={task.dueDate} />
                      <Estimate minutes={task.estimateMin} />
                      {task.subtasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">
                          <ListChecks className="w-3 h-3" strokeWidth={1.75} />
                          {doneSubtasks}/{task.subtasks.length}
                        </span>
                      )}
                      {task.sourcePlugin && (
                        <span className="ml-auto">
                          <PluginBadge pluginId={task.sourcePlugin} />
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="space-y-6">
            <TaskGroup title="Overdue" tasks={buckets.overdue} selectedId={selectedId} danger />
            <TaskGroup title="Due Today" tasks={buckets.dueToday} selectedId={selectedId} />
            <TaskGroup title="In Progress" tasks={buckets.inProgress} selectedId={selectedId} />
            <TaskGroup title="Up Next" tasks={buckets.upNext} selectedId={selectedId} />
          </div>
        </>
      )}

      {buckets.completedToday.length > 0 && (
        <section className="space-y-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            aria-expanded={showCompleted}
            className="flex items-center gap-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg-primary)]"
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform duration-150 ${showCompleted ? 'rotate-90' : ''}`}
              strokeWidth={2}
            />
            Completed Today
            <span className="ml-1 font-mono text-[11px] tabular-nums">{buckets.completedToday.length}</span>
          </button>
          {showCompleted && (
            <ul className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] divide-y divide-[var(--border-subtle)]">
              {buckets.completedToday.map((t) => (
                <TaskRow key={t.id} task={t} selected={t.id === selectedId} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

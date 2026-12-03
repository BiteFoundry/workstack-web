import { useState } from 'react';
import { Ban, ChevronRight, CircleCheck, Clock, LoaderCircle, Plus, RefreshCw, Star } from 'lucide-react';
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
      className="group/check grid place-items-center w-6 h-6 shrink-0 rounded-md transition-colors duration-150 hover:bg-[var(--bg-active)] active:scale-95"
    >
      {done ? (
        <StatusIcon status="done" />
      ) : (
        <>
          <span className="group-hover/check:hidden">
            <StatusIcon status={task.status} />
          </span>
          <CircleCheck className="hidden group-hover/check:block w-4 h-4 text-[var(--accent)]" strokeWidth={1.75} />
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
      className={`grid place-items-center w-7 h-7 shrink-0 rounded-md transition-[color,background-color,opacity] duration-150 hover:bg-[var(--bg-active)] focus-visible:opacity-100 ${
        pinned
          ? 'text-[var(--accent)]'
          : `text-[var(--fg-muted)] hover:text-[var(--fg-primary)] ${alwaysVisible ? '' : 'md:opacity-0 md:group-hover:opacity-100'}`
      }`}
    >
      <Star className={`w-4 h-4 ${pinned ? 'fill-current' : ''}`} strokeWidth={1.75} />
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

function rowTone(selected: boolean) {
  return selected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]';
}

function TaskRow({ task, selected }: { task: Task; selected: boolean }) {
  const { selectTask } = useWorkStack();
  const done = task.status === 'done';
  return (
    <li
      onClick={() => selectTask(task.id)}
      className={`group flex items-center gap-2.5 h-10 px-2 rounded-md cursor-pointer transition-colors duration-150 ${rowTone(selected)}`}
    >
      <StatusToggle task={task} />
      <span className="hidden sm:block w-[52px] shrink-0 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
      <button
        type="button"
        className={`flex-1 min-w-0 truncate text-left text-[13px] focus-visible:outline-offset-2 ${
          done ? 'line-through text-[var(--fg-muted)]' : 'text-[var(--fg-primary)]'
        }`}
      >
        {task.title}
      </button>
      {task.blockedBy.length > 0 && (
        <span
          title={`Blocked by ${task.blockedBy.join(', ')}`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] leading-none font-medium bg-[var(--warning-soft)] text-[var(--warning)]"
        >
          <Ban className="w-3 h-3" strokeWidth={2} />
          Blocked
        </span>
      )}
      <span className="hidden lg:flex gap-1.5 font-mono text-[11px] text-[var(--fg-muted)]">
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
    <section className="space-y-1">
      <h2 className="flex items-center gap-2 px-2 text-[13px] font-semibold text-[var(--fg-primary)]">
        {title}
        <span className={`font-mono text-[11px] tabular-nums ${danger ? 'text-[var(--danger)]' : 'text-[var(--fg-muted)]'}`}>
          {tasks.length}
        </span>
      </h2>
      <ul>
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
  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6 space-y-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">Focus</h1>
        <p className="text-[13px] tabular-nums text-[var(--fg-muted)]">
          {today}
          <span className="mx-2">·</span>
          <span className="text-[var(--fg-secondary)]">{openCount}</span> open
          <span className="mx-2">·</span>
          <span className="text-[var(--fg-secondary)]">{buckets.completedToday.length}</span> done today
        </p>
        <button
          type="button"
          onClick={onFocusQuickAdd}
          className="ml-auto hidden sm:inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-md border border-[var(--border-subtle)] text-[13px] text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          Add task
          <kbd className="ml-1 h-5 px-1.5 rounded border border-[var(--border-subtle)] text-[11px] leading-5 text-[var(--fg-muted)]">A</kbd>
        </button>
      </header>

      {openCount === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <CircleCheck className="w-8 h-8 text-[var(--accent)]" strokeWidth={1.5} />
          <h2 className="mt-3 text-[16px] font-semibold text-[var(--fg-primary)]">Every task is done</h2>
          <p className="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-[var(--fg-secondary)]">
            Capture the next thing with the Quick-Add bar, or pull fresh items from your connected apps into the Inbox.
          </p>
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={onFocusQuickAdd}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:translate-y-px"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              Add task
            </button>
            <button
              type="button"
              onClick={() => void pullPlugins()}
              disabled={isPulling}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[var(--border-subtle)] text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)] disabled:opacity-50"
            >
              {isPulling ? <LoaderCircle className="w-4 h-4 animate-spin" strokeWidth={1.75} /> : <RefreshCw className="w-4 h-4" strokeWidth={1.75} />}
              Pull plugins
            </button>
          </div>
        </div>
      ) : (
        <>
          <section aria-labelledby="top3" className="space-y-2">
            <div className="flex items-baseline gap-2 px-1">
              <h2 id="top3" className="text-[13px] font-semibold text-[var(--fg-primary)]">Top 3</h2>
              <span className="text-[12px] text-[var(--fg-muted)]">Pinned first, then overdue, due today, priority</span>
            </div>
            <ol className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {[0, 1, 2].map((slot) => {
                const task = buckets.topThree[slot];
                if (!task)
                  return (
                    <li key={slot} className="flex items-center gap-3 h-[60px] px-3">
                      <span className="w-6 font-mono text-[12px] tabular-nums text-[var(--fg-muted)]">#{slot + 1}</span>
                      <span className="text-[13px] text-[var(--fg-muted)]">Open slot. Star a task below to lock it here.</span>
                    </li>
                  );
                return (
                  <li
                    key={task.id}
                    onClick={() => selectTask(task.id)}
                    className={`group flex items-center gap-3 h-[60px] px-3 cursor-pointer transition-colors duration-150 ${rowTone(task.id === selectedId)}`}
                  >
                    <span className="w-6 font-mono text-[12px] font-medium tabular-nums text-[var(--fg-secondary)]">#{slot + 1}</span>
                    <StatusToggle task={task} />
                    <div className="flex-1 min-w-0">
                      <button type="button" className="block w-full truncate text-left text-[14px] font-medium text-[var(--fg-primary)] focus-visible:outline-offset-2">
                        {task.title}
                      </button>
                      <div className="mt-1 flex items-center gap-1.5 min-w-0 overflow-hidden [&>*]:shrink-0">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
                        <PriorityBadge priority={task.priority} />
                        <DueBadge dueDate={task.dueDate} />
                        <Estimate minutes={task.estimateMin} />
                        {task.sourcePlugin && <PluginBadge pluginId={task.sourcePlugin} />}
                      </div>
                    </div>
                    <PinToggle task={task} alwaysVisible />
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
        <section className="space-y-1">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            aria-expanded={showCompleted}
            className="flex items-center gap-1.5 h-7 px-2 rounded-md text-[13px] font-semibold text-[var(--fg-primary)] transition-colors duration-150 hover:bg-[var(--bg-hover)]"
          >
            <ChevronRight className={`w-4 h-4 text-[var(--fg-muted)] transition-transform duration-150 ${showCompleted ? 'rotate-90' : ''}`} strokeWidth={1.75} />
            Completed Today
            <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{buckets.completedToday.length}</span>
          </button>
          {showCompleted && (
            <ul>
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

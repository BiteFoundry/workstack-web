import { useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, ListChecks, Plus, Search, X } from 'lucide-react';
import { DueBadge, PluginBadge, PriorityBadge, StatusIcon } from '../components/Badges';
import { parseQuickAdd } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { PluginId, Priority, Task, TaskStatus } from '../types';

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'inbox', label: 'Inbox' },
  { status: 'ready', label: 'Ready' },
  { status: 'started', label: 'Started' },
  { status: 'done', label: 'Done' },
];

const PRIORITY_FILTERS: Array<Priority | 'all'> = ['all', 0, 1, 2, 3];

type SourceFilter = PluginId | 'manual' | 'all';

const CONTROL =
  'h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs transition-colors duration-150 hover:border-[var(--border-strong)]';

/** Open columns read by urgency; Done reads newest-first. */
function compareInColumn(status: TaskStatus) {
  return (a: Task, b: Task) => {
    if (status === 'done') return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
    if (a.priority !== b.priority) return a.priority - b.priority;
    const ad = a.dueDate ?? '9999-12-31';
    const bd = b.dueDate ?? '9999-12-31';
    return ad !== bd ? ad.localeCompare(bd) : a.id.localeCompare(b.id);
  };
}

export function BoardView() {
  const { state, setTaskStatus, selectTask } = useWorkStack();
  const [priority, setPriority] = useState<Priority | 'all'>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [query, setQuery] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);

  const needle = query.trim().toLowerCase();
  const filtersActive = priority !== 'all' || source !== 'all' || needle !== '';

  const visible = useMemo(
    () =>
      state.tasks.filter((t) => {
        if (priority !== 'all' && t.priority !== priority) return false;
        if (source === 'manual' && t.sourcePlugin !== null) return false;
        if (source !== 'all' && source !== 'manual' && t.sourcePlugin !== source) return false;
        if (needle && !`${t.id} ${t.title} ${t.tags.join(' ')}`.toLowerCase().includes(needle)) return false;
        return true;
      }),
    [state.tasks, priority, source, needle],
  );

  const columns = useMemo(
    () =>
      COLUMNS.map((col) => ({
        ...col,
        tasks: visible.filter((t) => t.status === col.status).sort(compareInColumn(col.status)),
      })),
    [visible],
  );

  const draggingStatus = state.tasks.find((t) => t.id === draggingId)?.status ?? null;

  function clearFilters() {
    setPriority('all');
    setSource('all');
    setQuery('');
  }

  function moveTask(task: Task, direction: -1 | 1) {
    const next = COLUMNS[COLUMNS.findIndex((c) => c.status === task.status) + direction];
    if (next) setTaskStatus(task.id, next.status);
  }

  function endDrag() {
    setDraggingId(null);
    setOverColumn(null);
  }

  function handleDragOver(e: DragEvent<HTMLElement>, status: TaskStatus) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overColumn !== status) setOverColumn(status);
  }

  function handleDragLeave(e: DragEvent<HTMLElement>, status: TaskStatus) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (overColumn === status) setOverColumn(null);
  }

  function handleDrop(e: DragEvent<HTMLElement>, status: TaskStatus) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    const task = state.tasks.find((t) => t.id === id);
    if (task && task.status !== status) setTaskStatus(task.id, status);
    endDrag();
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-4 lg:p-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="mr-auto flex items-baseline gap-3">
          <h1 className="font-display text-[34px] leading-none text-[var(--fg-primary)]">Board</h1>
          <span className="text-xs tabular-nums text-[var(--fg-muted)]">
            {filtersActive ? `${visible.length} of ${state.tasks.length} tasks` : `${state.tasks.length} tasks`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter by priority"
            className="inline-flex h-8 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
          >
            {PRIORITY_FILTERS.map((p) => {
              const active = priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPriority(p)}
                  className={`h-full rounded px-2 text-xs font-medium tabular-nums transition-colors duration-150 ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--fg-primary)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  {p === 'all' ? 'All' : `P${p}`}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filter by plugin source"
            value={source}
            onChange={(e) => setSource(e.target.value as SourceFilter)}
            className={`${CONTROL} px-2 text-[var(--fg-secondary)]`}
          >
            <option value="all">All sources</option>
            <option value="manual">Manual</option>
            {state.plugins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !query) return;
                e.stopPropagation();
                setQuery('');
              }}
              placeholder="Filter by title, ID, tag"
              aria-label="Filter tasks by text"
              spellCheck={false}
              className={`${CONTROL} w-52 pl-7 pr-2 text-[var(--fg-primary)] outline-none placeholder:text-[var(--fg-muted)] focus:border-[var(--accent)] focus-visible:outline-none`}
            />
          </div>

          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Clear filters
            </button>
          )}
        </div>
      </header>

      <div className="-mx-4 flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:grid-rows-[minmax(0,1fr)] lg:overflow-visible lg:px-0 lg:pb-0">
        {columns.map((col, colIndex) => {
          const isTarget = overColumn === col.status && draggingStatus !== null && draggingStatus !== col.status;
          return (
            <section
              key={col.status}
              aria-label={`${col.label}, ${col.tasks.length} tasks`}
              onDragOver={(e) => handleDragOver(e, col.status)}
              onDragLeave={(e) => handleDragLeave(e, col.status)}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`flex min-h-0 w-[280px] shrink-0 snap-start flex-col rounded-xl border transition-colors duration-150 lg:w-auto lg:min-w-0 ${
                isTarget ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-transparent bg-[var(--bg-rail)]'
              }`}
            >
              <header className="flex items-center gap-2 px-3 pb-2 pt-3">
                <StatusIcon status={col.status} className="h-3.5 w-3.5" />
                <h2 className="text-[13px] font-semibold text-[var(--fg-primary)]">{col.label}</h2>
                <span className="text-xs tabular-nums text-[var(--fg-muted)]">{col.tasks.length}</span>
              </header>

              <ol className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {col.tasks.length === 0 ? (
                  <li className="flex flex-1 items-center justify-center rounded-lg px-3 py-6 text-center text-xs text-[var(--fg-muted)]">
                    {filtersActive ? 'No tasks match these filters' : `Drag a card here or add one below`}
                  </li>
                ) : (
                  col.tasks.map((task) => (
                    <BoardCard
                      key={task.id}
                      task={task}
                      selected={state.selectedTaskId === task.id}
                      dragging={draggingId === task.id}
                      prevLabel={COLUMNS[colIndex - 1]?.label}
                      nextLabel={COLUMNS[colIndex + 1]?.label}
                      onSelect={() => selectTask(task.id)}
                      onMove={(direction) => moveTask(task, direction)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingId(task.id);
                      }}
                      onDragEnd={endDrag}
                    />
                  ))
                )}
              </ol>

              <ColumnQuickAdd status={col.status} label={col.label} />
            </section>
          );
        })}
      </div>
    </div>
  );
}

function BoardCard({
  task,
  selected,
  dragging,
  prevLabel,
  nextLabel,
  onSelect,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  task: Task;
  selected: boolean;
  dragging: boolean;
  prevLabel: string | undefined;
  nextLabel: string | undefined;
  onSelect: () => void;
  onMove: (direction: -1 | 1) => void;
  onDragStart: (e: DragEvent<HTMLLIElement>) => void;
  onDragEnd: () => void;
}) {
  const doneCount = task.subtasks.filter((s) => s.done).length;
  const allDone = task.subtasks.length > 0 && doneCount === task.subtasks.length;
  const extraTags = task.tags.length - 2;

  return (
    <li
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`group cursor-grab rounded-xl border bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,opacity] duration-150 active:cursor-grabbing ${
        selected
          ? 'border-[var(--accent)] ring-1 ring-[var(--accent-border)] shadow-[var(--shadow-card-hover)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]'
      } ${dragging ? 'opacity-40' : ''}`}
    >
      <div className="flex h-5 items-center gap-2">
        <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
        <PriorityBadge priority={task.priority} />
        <span className="flex-1" />
        {task.subtasks.length > 0 && (
          <span
            title={`${doneCount} of ${task.subtasks.length} subtasks done`}
            className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
              allDone ? 'text-[var(--accent)]' : 'text-[var(--fg-muted)]'
            }`}
          >
            <ListChecks className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            {doneCount}/{task.subtasks.length}
          </span>
        )}
        <span className="-mr-1.5 flex items-center opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          {prevLabel && <MoveButton label={`Move ${task.id} to ${prevLabel}`} direction={-1} onMove={onMove} />}
          {nextLabel && <MoveButton label={`Move ${task.id} to ${nextLabel}`} direction={1} onMove={onMove} />}
        </span>
      </div>

      {/* Keyboard and screen-reader entry point; the click bubbles to the card. */}
      <button
        type="button"
        className={`mt-1.5 block w-full text-left text-[13px] font-medium leading-snug [text-wrap:pretty] ${
          task.status === 'done' ? 'text-[var(--fg-secondary)]' : 'text-[var(--fg-primary)]'
        }`}
      >
        {task.title}
      </button>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <DueBadge dueDate={task.dueDate} />
        {task.sourcePlugin && <PluginBadge pluginId={task.sourcePlugin} />}
        {task.tags.slice(0, 2).map((tag) => (
          <span key={tag} className="text-[11px] text-[var(--fg-muted)]">
            #{tag}
          </span>
        ))}
        {extraTags > 0 && (
          <span title={task.tags.slice(2).map((t) => `#${t}`).join(' ')} className="text-[11px] tabular-nums text-[var(--fg-muted)]">
            +{extraTags}
          </span>
        )}

      </div>
    </li>
  );
}

function MoveButton({ label, direction, onMove }: { label: string; direction: -1 | 1; onMove: (d: -1 | 1) => void }) {
  const Icon = direction === -1 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onMove(direction);
      }}
      className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

function ColumnQuickAdd({ status, label }: { status: TaskStatus; label: string }) {
  const { quickAddTask } = useWorkStack();
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    if (!parseQuickAdd(value).title) {
      setError('A task needs a title, not just tokens');
      return;
    }
    quickAddTask(value, status);
    setValue('');
    setError(null);
  }

  return (
    <form onSubmit={submit} className="px-2 pb-2">
      <div className="flex h-8 items-center gap-2 rounded-md border border-transparent px-2 text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-surface)]">
        <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            if (value) setValue('');
            else e.currentTarget.blur();
          }}
          placeholder={`Add to ${label}`}
          aria-label={`Add task to ${label}`}
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-xs text-[var(--fg-primary)] outline-none placeholder:text-[var(--fg-muted)] focus-visible:outline-none"
        />
      </div>
      {error ? (
        <p role="alert" className="px-2 pt-1 text-[11px] text-[var(--danger)]">
          {error}
        </p>
      ) : (
        focused && <p className="px-2 pt-1 font-mono text-[11px] text-[var(--fg-muted)]">!P1 @tomorrow ~30m #tag</p>
      )}
    </form>
  );
}

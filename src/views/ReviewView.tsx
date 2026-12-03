import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { PriorityBadge, StatusIcon } from '../components/Badges';
import {
  addDays,
  formatEstimate,
  isoDate,
  objectiveProgress,
  renderDailyReportMarkdown,
  renderWeeklyReportMarkdown,
} from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { DayCheckin, Task, WorklogEntry } from '../types';
import { ProgressBar } from './ObjectivesView';

type Mode = 'daily' | 'weekly';
type Kind = WorklogEntry['kind'];

const PANEL = 'rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]';
const PANEL_HEAD = 'flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3';
const TITLE = 'text-[13px] font-semibold text-[var(--fg-primary)]';
const META = 'text-[12px] tabular-nums text-[var(--fg-secondary)]';
const LABEL = 'block text-[12px] font-medium text-[var(--fg-secondary)]';
const EMPTY = 'px-4 py-6 text-[13px] text-[var(--fg-secondary)]';
const INPUT =
  'h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] focus-visible:outline-none';
const BTN_PRIMARY =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--ink-btn)] px-3 text-[13px] font-medium text-[var(--ink-btn-fg)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[var(--ink-btn)] disabled:active:translate-y-0';
const BTN_SECONDARY =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-3 text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)] aria-expanded:bg-[var(--bg-hover)] aria-expanded:text-[var(--fg-primary)]';
const ICON_BTN =
  'inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] disabled:pointer-events-none disabled:opacity-40';

const MODE_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
] as const;

const KIND_OPTIONS = [
  { value: 'log', label: 'Log' },
  { value: 'checkpoint', label: 'Checkpoint' },
  { value: 'handoff', label: 'Handoff' },
] as const;

const KIND_STYLE: Record<Kind, string> = {
  log: 'border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--fg-secondary)]',
  checkpoint: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
  handoff: 'border-[var(--info)]/25 bg-[var(--info-soft)] text-[var(--info)]',
};

const ENERGY_LABELS: Record<DayCheckin['energy'], string> = { 1: 'Drained', 2: 'Low', 3: 'Steady', 4: 'Good', 5: 'Peak' };
const ENERGY_LEVELS = [1, 2, 3, 4, 5] as const;

function sumMinutes(logs: WorklogEntry[]): number {
  return logs.reduce((acc, w) => acc + (w.minutes ?? 0), 0);
}

function newestFirst(logs: WorklogEntry[]): WorklogEntry[] {
  return [...logs].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
}

function byCompletedDesc(a: Task, b: Task): number {
  return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(new Date(`${today}T00:00:00`), -1)) return 'Yesterday';
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  small = false,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  small?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex shrink-0 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-8 p-0.5`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-full rounded font-medium transition-colors duration-150 ${small ? 'px-2 text-[12px]' : 'px-3 text-[13px]'} ${o.value === value ? 'bg-[var(--bg-active)] text-[var(--fg-primary)]' : 'text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TaskRow({ task, selected, meta, onSelect }: { task: Task; selected: boolean; meta: ReactNode; onSelect: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={`flex w-full items-center gap-2.5 px-4 py-2 text-left transition-colors duration-150 ${selected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'}`}
      >
        <StatusIcon status={task.status} className="h-4 w-4 shrink-0" />
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--fg-primary)]">{task.title}</span>
        <PriorityBadge priority={task.priority} />
        <span className="w-11 shrink-0 text-right font-mono text-[12px] tabular-nums text-[var(--fg-secondary)]">{meta}</span>
      </button>
    </li>
  );
}

function WorklogRow({
  entry,
  task,
  selected,
  onSelectTask,
}: {
  entry: WorklogEntry;
  task: Task | undefined;
  selected: boolean;
  onSelectTask: (taskId: string) => void;
}) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <time className="w-10 shrink-0 font-mono text-[12px] leading-5 tabular-nums text-[var(--fg-secondary)]">{entry.time}</time>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-5 text-[var(--fg-primary)]">{entry.text}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex h-5 items-center rounded border px-1.5 text-[11px] font-medium ${KIND_STYLE[entry.kind]}`}>
            {KIND_OPTIONS.find((k) => k.value === entry.kind)?.label}
          </span>
          {task ? (
            <button
              type="button"
              onClick={() => onSelectTask(task.id)}
              title={`Open ${task.id} in the inspector`}
              className={`inline-flex h-5 min-w-0 max-w-full items-center sm:max-w-[18rem] gap-1.5 rounded border px-1.5 text-[11px] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg-primary)] ${selected ? 'border-[var(--accent-border)] text-[var(--fg-primary)]' : 'border-[var(--border-subtle)] text-[var(--fg-secondary)]'}`}
            >
              <span className="shrink-0 whitespace-nowrap font-mono">{task.id}</span>
              <span className="truncate">{task.title}</span>
            </button>
          ) : (
            entry.taskId && (
              <span className="font-mono text-[11px] text-[var(--fg-muted)]" title="This task has been deleted">
                {entry.taskId}
              </span>
            )
          )}
        </div>
      </div>
      {entry.minutes ? (
        <span className="shrink-0 font-mono text-[12px] leading-5 tabular-nums text-[var(--fg-secondary)]">{formatEstimate(entry.minutes)}</span>
      ) : null}
    </li>
  );
}

function CheckinPanel({ date, existing, onSave }: { date: string; existing: DayCheckin | undefined; onSave: (c: DayCheckin) => void }) {
  const [energy, setEnergy] = useState<DayCheckin['energy']>(existing?.energy ?? 3);
  const [topWin, setTopWin] = useState(existing?.topWin ?? '');
  const [blocker, setBlocker] = useState(existing?.blocker ?? '');
  const [planNote, setPlanNote] = useState(existing?.planNote ?? '');

  const draft: DayCheckin = { date, energy, topWin: topWin.trim(), blocker: blocker.trim(), planNote: planNote.trim() };
  const saved =
    existing !== undefined &&
    existing.energy === draft.energy &&
    existing.topWin === draft.topWin &&
    existing.blocker === draft.blocker &&
    existing.planNote === draft.planNote;

  const fields = [
    { id: 'checkin-top-win', label: 'Top win', value: topWin, set: setTopWin, placeholder: 'The one thing that moved the needle' },
    { id: 'checkin-blocker', label: 'Blocker', value: blocker, set: setBlocker, placeholder: 'What is slowing you down?' },
    { id: 'checkin-plan', label: 'Tomorrow focus', value: planNote, set: setPlanNote, placeholder: 'First thing you will pick up next' },
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };

  return (
    <section className={PANEL} aria-labelledby="checkin-title">
      <header className={PANEL_HEAD}>
        <h2 id="checkin-title" className={TITLE}>
          Daily Check-in
        </h2>
        <span className={META}>{!existing ? 'Not checked in' : saved ? 'Saved' : 'Unsaved changes'}</span>
      </header>
      <form onSubmit={submit} className="space-y-3.5 px-4 py-4">
        <div>
          <span id="checkin-energy" className={LABEL}>
            Energy
          </span>
          <div className="mt-1.5 flex items-center gap-3">
            <div role="radiogroup" aria-labelledby="checkin-energy" className="flex gap-1">
              {ENERGY_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={level === energy}
                  aria-label={`${level} of 5, ${ENERGY_LABELS[level]}`}
                  onClick={() => setEnergy(level)}
                  className={`h-7 w-8 rounded-full border text-[12px] font-semibold tabular-nums transition-colors ${level === energy ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--fg-primary)]'}`}
                >
                  {level}
                </button>
              ))}
            </div>
            <span className="text-[12px] text-[var(--fg-secondary)]">{ENERGY_LABELS[energy]}</span>
          </div>
        </div>
        {fields.map((f) => (
          <div key={f.id}>
            <label htmlFor={f.id} className={LABEL}>
              {f.label}
            </label>
            <input
              id={f.id}
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              placeholder={f.placeholder}
              className={`${INPUT} mt-1.5 w-full`}
            />
          </div>
        ))}
        <div className="flex justify-end pt-0.5">
          <button type="submit" disabled={saved} className={BTN_PRIMARY}>
            {saved ? (
              <>
                <Check className="h-4 w-4" strokeWidth={1.75} />
                Saved
              </>
            ) : (
              'Save Check-in'
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

function WorklogComposer({
  tasks,
  onSubmit,
}: {
  tasks: Task[];
  onSubmit: (text: string, options: { taskId: string | null; minutes: number | null; kind: Kind }) => void;
}) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('log');
  const [taskId, setTaskId] = useState('');
  const [minutes, setMinutes] = useState('');

  const groups = [
    { label: 'Open', items: tasks.filter((t) => t.status !== 'done') },
    { label: 'Completed', items: tasks.filter((t) => t.status === 'done') },
  ].filter((g) => g.items.length > 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const mins = Math.round(Number(minutes));
    onSubmit(text, { taskId: taskId || null, minutes: mins > 0 ? mins : null, kind });
    setText('');
    setMinutes('');
  };

  return (
    <form onSubmit={submit} className="space-y-2 border-b border-[var(--border-subtle)] px-4 py-3" aria-label="Add worklog entry">
      <input
        aria-label="Worklog entry"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What did you just finish, decide or hand off?"
        className={`${INPUT} w-full`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented small label="Entry kind" value={kind} options={KIND_OPTIONS} onChange={setKind} />
        <select
          aria-label="Linked task"
          value={taskId}
          onChange={(e) => setTaskId(e.target.value)}
          className={`${INPUT} min-w-0 flex-1 basis-40`}
        >
          <option value="">No linked task</option>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.items.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.title.length > 56 ? `${t.title.slice(0, 55)}…` : t.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <div className="relative">
          <input
            type="number"
            min={1}
            inputMode="numeric"
            aria-label="Minutes spent"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className={`${INPUT} w-20 appearance-none pr-9 font-mono tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[var(--fg-muted)]">min</span>
        </div>
        <button type="submit" disabled={!text.trim()} className={BTN_PRIMARY}>
          Log Entry
        </button>
      </div>
    </form>
  );
}

export function ReviewView() {
  const { state, addWorklog, saveCheckin, selectTask, setActiveView, pushToast } = useWorkStack();
  const { tasks, worklogs, objectives, inbox, checkins, selectedTaskId } = state;
  const today = isoDate();
  const [mode, setMode] = useState<Mode>('daily');
  const [date, setDate] = useState(today);
  const [previewOpen, setPreviewOpen] = useState(false);

  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  // Same predicate as renderDailyReportMarkdown so the panel and the exported report always agree.
  const doneOnDate = useMemo(
    () => tasks.filter((t) => t.status === 'done' && t.completedAt?.startsWith(date)).sort(byCompletedDesc),
    [tasks, date],
  );
  const shipped = useMemo(() => tasks.filter((t) => t.status === 'done').sort(byCompletedDesc), [tasks]);
  const dayLogs = useMemo(() => newestFirst(worklogs.filter((w) => w.date === date)), [worklogs, date]);
  const archive = useMemo(() => {
    const groups = new Map<string, WorklogEntry[]>();
    for (const w of newestFirst(worklogs)) groups.set(w.date, [...(groups.get(w.date) ?? []), w]);
    return [...groups.entries()];
  }, [worklogs]);

  const markdown =
    mode === 'daily'
      ? renderDailyReportMarkdown(date, tasks, worklogs, checkins[date])
      : renderWeeklyReportMarkdown(tasks, objectives, worklogs);

  const triaged = inbox.filter((i) => i.status !== 'unread').length;
  const stats: Array<{ label: string; value: ReactNode }> = [
    { label: 'Completed', value: mode === 'daily' ? doneOnDate.length : shipped.length },
    mode === 'daily'
      ? { label: 'Active', value: tasks.filter((t) => t.status === 'started').length }
      : { label: 'Active / queued', value: tasks.length - shipped.length },
    { label: 'Deep work logged', value: formatEstimate(sumMinutes(mode === 'daily' ? dayLogs : worklogs)) || '0m' },
    {
      label: 'Inbox triaged',
      value: (
        <>
          {triaged}
          <span className="font-normal text-[var(--fg-secondary)]"> / {inbox.length}</span>
        </>
      ),
    },
  ];

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      pushToast(mode === 'daily' ? `Copied daily report for ${date}` : 'Copied weekly report', 'success');
    } catch {
      setPreviewOpen(true);
      pushToast('Clipboard is blocked here. Copy the report from the preview instead.', 'error');
    }
  };

  const shiftDate = (days: number) => setDate((d) => addDays(new Date(`${d}T00:00:00`), days));
  const isToday = date === today;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 lg:p-6">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="font-display text-[34px] leading-none text-[var(--fg-primary)]">Review</h1>
          <Segmented label="Review period" value={mode} options={MODE_OPTIONS} onChange={setMode} />
          {mode === 'daily' ? (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => shiftDate(-1)} aria-label="Previous day" className={ICON_BTN}>
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <input
                type="date"
                aria-label="Review date"
                value={date}
                max={today}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className={`${INPUT} font-mono tabular-nums`}
              />
              <button type="button" onClick={() => shiftDate(1)} disabled={date >= today} aria-label="Next day" className={ICON_BTN}>
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
              {!isToday && (
                <button type="button" onClick={() => setDate(today)} className="ml-1 text-[12px] font-medium text-[var(--accent)] hover:underline">
                  Today
                </button>
              )}
            </div>
          ) : (
            <span className="text-[13px] text-[var(--fg-secondary)]">Execution summary across all tracked work</span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              aria-expanded={previewOpen}
              aria-controls="review-markdown-preview"
              className={BTN_SECONDARY}
            >
              Preview Markdown
              <ChevronDown className={`h-4 w-4 transition-transform duration-150 ${previewOpen ? 'rotate-180' : ''}`} strokeWidth={1.75} />
            </button>
            <button type="button" onClick={copyReport} className={BTN_PRIMARY}>
              <Copy className="h-4 w-4" strokeWidth={1.75} />
              Copy Markdown Report
            </button>
          </div>
        </header>

        {previewOpen && (
          <section id="review-markdown-preview" aria-label="Markdown report preview" className={`${PANEL} ws-enter`}>
            <header className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-2">
              <span className={META}>Exact Markdown the CLI emits for this {mode === 'daily' ? 'day' : 'summary'}</span>
              <span className={`${META} font-mono`}>{markdown.split('\n').length} lines</span>
            </header>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-[12px] leading-5 text-[var(--fg-secondary)]">
              {markdown}
            </pre>
          </section>
        )}

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="flex items-baseline justify-between gap-3 bg-[var(--bg-surface)] px-4 py-2.5">
              <dt className="text-[12px] text-[var(--fg-secondary)]">{s.label}</dt>
              <dd className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-[var(--fg-primary)]">{s.value}</dd>
            </div>
          ))}
        </dl>

        {mode === 'daily' ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:items-start">
            <div className="space-y-4 lg:col-span-2">
              <CheckinPanel key={date} date={date} existing={checkins[date]} onSave={saveCheckin} />
              <section className={PANEL} aria-labelledby="completed-title">
                <header className={PANEL_HEAD}>
                  <h2 id="completed-title" className={TITLE}>
                    {isToday ? 'Completed Today' : `Completed on ${date}`}
                  </h2>
                  <span className={META}>{doneOnDate.length}</span>
                </header>
                {doneOnDate.length === 0 ? (
                  <p className={EMPTY}>
                    {isToday
                      ? 'Nothing completed yet today. Tasks you mark Done show up here with their finish time.'
                      : `No tasks were completed on ${date}.`}
                  </p>
                ) : (
                  <ul className="py-1">
                    {doneOnDate.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        selected={t.id === selectedTaskId}
                        meta={t.completedAt ? new Date(t.completedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}
                        onSelect={() => selectTask(t.id)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className={`${PANEL} lg:col-span-3`} aria-labelledby="worklog-title">
              <header className={PANEL_HEAD}>
                <h2 id="worklog-title" className={TITLE}>
                  Worklog Timeline
                </h2>
                <span className={META}>
                  {dayLogs.length} {dayLogs.length === 1 ? 'entry' : 'entries'} · {formatEstimate(sumMinutes(dayLogs)) || '0m'}
                </span>
              </header>
              {isToday ? (
                <WorklogComposer tasks={tasks} onSubmit={addWorklog} />
              ) : (
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-2.5 text-[12px] text-[var(--fg-secondary)]">
                  <span>New entries are always recorded against today.</span>
                  <button type="button" onClick={() => setDate(today)} className="font-medium text-[var(--accent)] hover:underline">
                    Go to Today
                  </button>
                </div>
              )}
              {dayLogs.length === 0 ? (
                <p className={EMPTY}>
                  {isToday
                    ? 'No entries yet today. Log a checkpoint or handoff above and it lands in the daily report.'
                    : `No worklog entries on ${date}.`}
                </p>
              ) : (
                <ol className="divide-y divide-[var(--border-subtle)]">
                  {dayLogs.map((w) => (
                    <WorklogRow
                      key={w.id}
                      entry={w}
                      task={w.taskId ? taskById.get(w.taskId) : undefined}
                      selected={w.taskId !== null && w.taskId === selectedTaskId}
                      onSelectTask={selectTask}
                    />
                  ))}
                </ol>
              )}
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:items-start">
            <div className="space-y-4 lg:col-span-2">
              <section className={PANEL} aria-labelledby="rollup-title">
                <header className={PANEL_HEAD}>
                  <h2 id="rollup-title" className={TITLE}>
                    Objectives
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('objectives')}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--fg-secondary)] transition-colors hover:text-[var(--fg-primary)]"
                  >
                    Open Objectives
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </header>
                {objectives.length === 0 ? (
                  <p className={EMPTY}>No objectives yet. Create one in Objectives to roll progress up here.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {objectives.map((o) => {
                      const pct = objectiveProgress(o);
                      return (
                        <li key={o.id} className="px-4 py-3">
                          <div className="flex items-baseline gap-2">
                            <span className="shrink-0 font-mono text-[12px] text-[var(--fg-secondary)]">{o.id}</span>
                            <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--fg-primary)]">{o.title}</span>
                            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--fg-primary)]">{pct}%</span>
                          </div>
                          <ProgressBar value={pct} label={`${o.id} progress`} className="mt-2" />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className={PANEL} aria-labelledby="shipped-title">
                <header className={PANEL_HEAD}>
                  <h2 id="shipped-title" className={TITLE}>
                    Shipped
                  </h2>
                  <span className={META}>{shipped.length}</span>
                </header>
                {shipped.length === 0 ? (
                  <p className={EMPTY}>Nothing shipped yet. Completed tasks are listed here as highlights.</p>
                ) : (
                  <ul className="py-1">
                    {shipped.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        selected={t.id === selectedTaskId}
                        meta={t.completedAt?.slice(5, 10) ?? ''}
                        onSelect={() => selectTask(t.id)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className={`${PANEL} lg:col-span-3`} aria-labelledby="archive-title">
              <header className={PANEL_HEAD}>
                <h2 id="archive-title" className={TITLE}>
                  Worklog Archive
                </h2>
                <span className={META}>
                  {worklogs.length} {worklogs.length === 1 ? 'entry' : 'entries'} · {formatEstimate(sumMinutes(worklogs)) || '0m'}
                </span>
              </header>
              {archive.length === 0 ? (
                <p className={EMPTY}>No worklog entries yet. Switch to Daily to log your first one.</p>
              ) : (
                archive.map(([day, entries]) => (
                  <div key={day}>
                    <h3 className="flex items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-4 py-1.5">
                      <span className="text-[12px] font-semibold text-[var(--fg-primary)]">
                        {dayLabel(day, today)} <span className="ml-1 font-mono font-normal text-[var(--fg-secondary)]">{day}</span>
                      </span>
                      <span className={META}>{formatEstimate(sumMinutes(entries)) || '0m'}</span>
                    </h3>
                    <ol className="divide-y divide-[var(--border-subtle)]">
                      {entries.map((w) => (
                        <WorklogRow
                          key={w.id}
                          entry={w}
                          task={w.taskId ? taskById.get(w.taskId) : undefined}
                          selected={w.taskId !== null && w.taskId === selectedTaskId}
                          onSelectTask={selectTask}
                        />
                      ))}
                    </ol>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
    </div>
  );
}

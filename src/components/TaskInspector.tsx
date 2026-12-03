import { useState } from 'react';
import { Copy, ExternalLink, Star, Terminal, Trash2, X } from 'lucide-react';
import { PluginBadge } from './Badges';
import { BUILTIN_PLUGINS } from '../data/demoSeed';
import { renderTaskContextMarkdown } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { Priority, Task, TaskStatus } from '../types';

const STATUSES: TaskStatus[] = ['inbox', 'ready', 'started', 'done'];
const CONTROL =
  'h-8 w-full px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--fg-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:border-[var(--accent)]';
const ICON_BTN =
  'grid place-items-center w-7 h-7 rounded-md transition-colors duration-150 hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)]';
const LABEL = 'text-[12px] font-medium text-[var(--fg-muted)]';

function copyText(text: string, done: string, pushToast: (m: string, t?: 'success' | 'error') => void) {
  navigator.clipboard.writeText(text).then(
    () => pushToast(done, 'success'),
    () => pushToast('Clipboard blocked by the browser. Try again from a focused tab.', 'error'),
  );
}

function renderInline(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g).map((part, i) => {
    if (/^`[^`]+`$/.test(part))
      return (
        <code key={i} className="px-1 py-px rounded bg-[var(--bg-hover)] text-[12px] text-[var(--fg-primary)]">
          {part.slice(1, -1)}
        </code>
      );
    if (/^\*\*[^*]+\*\*$/.test(part))
      return (
        <strong key={i} className="font-semibold text-[var(--fg-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
    if (link)
      return (
        <a key={i} href={link[2]} target="_blank" rel="noreferrer" className="underline text-[var(--fg-primary)]">
          {link[1]}
        </a>
      );
    return part;
  });
}

const BLOCK_START = /^(```|#{1,6}\s|\s*(?:[-*]|\d+\.)\s)/;

export function Markdown({ source }: { source: string }) {
  const lines = source.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = blocks.length;
    if (line.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      i++;
      blocks.push(
        <pre key={key} className="overflow-x-auto p-3 rounded-md bg-[var(--bg-hover)] text-[12px] leading-relaxed text-[var(--fg-primary)]">
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <h4 key={key} className="pt-1 text-[13px] font-semibold text-[var(--fg-primary)]">
          {renderInline(heading[1])}
        </h4>,
      );
      i++;
      continue;
    }
    const ordered = /^\s*\d+\.\s/.test(line);
    if (ordered || /^\s*[-*]\s/.test(line)) {
      const itemRe = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*]\s+(.*)$/;
      const items: string[] = [];
      for (let m = itemRe.exec(line); m; m = i < lines.length ? itemRe.exec(lines[i]) : null) {
        items.push(m[1]);
        i++;
      }
      const ListTag = ordered ? 'ol' : 'ul';
      blocks.push(
        <ListTag key={key} className={`pl-5 space-y-1 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-[var(--fg-muted)]`}>
          {items.map((item, j) => (
            <li key={j}>{renderInline(item)}</li>
          ))}
        </ListTag>,
      );
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !BLOCK_START.test(lines[i])) para.push(lines[i++]);
    blocks.push(<p key={key}>{renderInline(para.join(' '))}</p>);
  }
  return <div className="space-y-2.5 text-[13px] leading-relaxed text-[var(--fg-secondary)]">{blocks}</div>;
}

export function TaskInspector() {
  const { state, selectTask } = useWorkStack();
  const task = state.tasks.find((t) => t.id === state.selectedTaskId);
  if (!task) return null;
  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" onClick={() => selectTask(null)} aria-hidden="true" />
      <aside
        aria-label={`Task ${task.id}`}
        className="ws-enter fixed inset-y-0 right-0 z-40 flex flex-col w-full max-w-[420px] bg-[var(--bg-surface)] shadow-[var(--shadow-overlay)] xl:static xl:z-auto xl:w-[380px] xl:max-w-none xl:shrink-0 xl:shadow-none xl:border-l xl:border-[var(--border-subtle)]"
      >
        <InspectorBody key={task.id} task={task} />
      </aside>
    </>
  );
}

function InspectorBody({ task }: { task: Task }) {
  const ws = useWorkStack();
  const { state, updateTask, pushToast } = ws;
  const [title, setTitle] = useState(task.title);
  const [tagDraft, setTagDraft] = useState('');
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [editing, setEditing] = useState(!task.detail.trim());
  const [confirmDelete, setConfirmDelete] = useState(false);

  const plugin = BUILTIN_PLUGINS.find((p) => p.id === task.sourcePlugin);
  const origin = state.inbox.find((item) => item.convertedTaskId === task.id);
  const handoff = plugin && (origin ? `${plugin.handoffCommand} ${origin.handoffArgs}` : plugin.handoffCommand);
  const doneCount = task.subtasks.filter((s) => s.done).length;

  function commitTitle() {
    const clean = title.trim();
    if (clean && clean !== task.title) updateTask(task.id, { title: clean });
    else setTitle(task.title);
  }

  function addTag(e: React.FormEvent) {
    e.preventDefault();
    const tag = tagDraft.trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (tag && !task.tags.includes(tag)) updateTask(task.id, { tags: [...task.tags, tag] });
    setTagDraft('');
  }

  return (
    <>
      <header className="flex items-center gap-1 h-12 px-4 shrink-0 border-b border-[var(--border-subtle)]">
        <span className="flex-1 font-mono text-[12px] tabular-nums text-[var(--fg-muted)]">{task.id}</span>
        <button
          type="button"
          onClick={() => ws.togglePinnedFocus(task.id)}
          aria-pressed={task.pinnedFocus}
          title={task.pinnedFocus ? 'Unpin from Focus' : 'Pin to Focus'}
          className={`${ICON_BTN} ${task.pinnedFocus ? 'text-[var(--accent)]' : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'}`}
        >
          <Star className={`w-4 h-4 ${task.pinnedFocus ? 'fill-current' : ''}`} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => ws.selectTask(null)}
          aria-label="Close inspector"
          className={`${ICON_BTN} text-[var(--fg-muted)] hover:text-[var(--fg-primary)]`}
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-6">
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
          rows={2}
          aria-label="Task title"
          className="w-full -mx-1.5 px-1.5 py-1 resize-none field-sizing-content rounded-md bg-transparent text-[16px] font-semibold leading-snug text-[var(--fg-primary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-visible:outline-none focus:bg-[var(--bg-hover)]"
        />

        <dl className="grid grid-cols-[76px_1fr] items-center gap-x-3 gap-y-2.5">
          <dt className={LABEL}>Status</dt>
          <dd>
            <div
              role="group"
              aria-label="Task status"
              className="grid grid-cols-4 gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
            >
              {STATUSES.map((s) => {
                const active = task.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => ws.setTaskStatus(task.id, s)}
                    className={`h-7 rounded-md text-[11.5px] font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-[var(--shadow-card)]'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                    }`}
                  >
                    {s[0].toUpperCase() + s.slice(1)}
                  </button>
                );
              })}
            </div>
          </dd>
          <dt className={LABEL}>Priority</dt>
          <dd>
            <div
              role="group"
              aria-label="Task priority"
              className="grid grid-cols-4 gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
            >
              {([0, 1, 2, 3] as Priority[]).map((p) => {
                const active = task.priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateTask(task.id, { priority: p })}
                    className={`h-7 rounded-md font-mono text-[11.5px] font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-[var(--shadow-card)]'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                    }`}
                  >
                    P{p}
                  </button>
                );
              })}
            </div>
          </dd>
          <dt className={LABEL}>Due</dt>
          <dd>
            <input
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => updateTask(task.id, { dueDate: e.target.value || null })}
              className={`${CONTROL} font-mono tabular-nums`}
            />
          </dd>
          <dt className={LABEL}>Estimate</dt>
          <dd className="relative">
            <input
              type="number"
              min={0}
              step={5}
              value={task.estimateMin ?? ''}
              onChange={(e) =>
                updateTask(task.id, { estimateMin: e.target.value ? Math.max(0, Math.round(Number(e.target.value))) : null })
              }
              placeholder="None"
              className={`${CONTROL} pr-10 font-mono tabular-nums placeholder:text-[var(--fg-muted)]`}
            />
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[var(--fg-muted)]">min</span>
          </dd>
          <dt className={LABEL}>Objective</dt>
          <dd>
            <select
              value={task.objectiveId ?? ''}
              onChange={(e) => updateTask(task.id, { objectiveId: e.target.value || null })}
              className={CONTROL}
            >
              <option value="">None</option>
              {state.objectives.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} · {o.title}
                </option>
              ))}
            </select>
          </dd>
          <dt className={`${LABEL} self-start pt-1.5`}>Tags</dt>
          <dd className="flex flex-wrap items-center gap-1">
            {task.tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-0.5 h-6 pl-1.5 pr-0.5 rounded bg-[var(--bg-hover)] font-mono text-[11px] text-[var(--fg-secondary)]">
                #{tag}
                <button
                  type="button"
                  onClick={() => updateTask(task.id, { tags: task.tags.filter((t) => t !== tag) })}
                  aria-label={`Remove tag ${tag}`}
                  className="grid place-items-center w-4 h-4 rounded text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-active)] hover:text-[var(--fg-primary)]"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              </span>
            ))}
            <form onSubmit={addTag} className="flex-1 min-w-[80px]">
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                placeholder="Add tag"
                aria-label="Add tag"
                className="w-full h-6 px-1.5 rounded bg-transparent font-mono text-[11px] text-[var(--fg-primary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-visible:outline-none focus:bg-[var(--bg-hover)] placeholder:text-[var(--fg-muted)]"
              />
            </form>
          </dd>
        </dl>

        {(plugin || task.sourceUrl) && (
          <section className="space-y-2">
            <h3 className={LABEL}>Source</h3>
            <div className="flex items-center gap-2 min-w-0">
              {plugin && <PluginBadge pluginId={plugin.id} />}
              {task.sourceRef && (
                <span className="flex-1 min-w-0 truncate font-mono text-[12px] text-[var(--fg-secondary)]">{task.sourceRef}</span>
              )}
              {task.sourceUrl && (
                <a
                  href={task.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto inline-flex items-center gap-1 h-6 px-1.5 rounded text-[12px] text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
                >
                  Open
                  <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                </a>
              )}
            </div>
            {handoff && (
              <button
                type="button"
                onClick={() => copyText(handoff, 'Handoff command copied', pushToast)}
                title="Copy CLI handoff command"
                className="flex items-center gap-2 w-full h-8 px-2.5 rounded-md bg-[var(--bg-hover)] text-left transition-colors duration-150 hover:bg-[var(--bg-active)]"
              >
                <Terminal className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)]" strokeWidth={1.75} />
                <code className="flex-1 min-w-0 truncate text-[12px] text-[var(--fg-primary)]">{handoff}</code>
                <Copy className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)]" strokeWidth={1.75} />
              </button>
            )}
          </section>
        )}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className={LABEL}>Subtasks</h3>
            {task.subtasks.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">
                {doneCount}/{task.subtasks.length}
              </span>
            )}
          </div>
          {task.subtasks.length > 0 && (
            <div className="h-1 rounded-full bg-[var(--bg-active)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-150"
                style={{ width: `${(doneCount / task.subtasks.length) * 100}%` }}
              />
            </div>
          )}
          <ul>
            {task.subtasks.map((s) => (
              <li key={s.id}>
                <label className="flex items-center gap-2.5 min-h-8 px-1.5 rounded-md cursor-pointer transition-colors duration-150 hover:bg-[var(--bg-hover)]">
                  <input
                    type="checkbox"
                    checked={s.done}
                    onChange={() => ws.toggleSubtask(task.id, s.id)}
                    className="w-3.5 h-3.5 shrink-0 accent-[var(--accent)]"
                  />
                  <span className={`text-[13px] ${s.done ? 'line-through text-[var(--fg-muted)]' : 'text-[var(--fg-primary)]'}`}>
                    {s.title}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ws.addSubtask(task.id, subtaskDraft);
              setSubtaskDraft('');
            }}
          >
            <input
              value={subtaskDraft}
              onChange={(e) => setSubtaskDraft(e.target.value)}
              placeholder="Add a subtask and press Enter"
              aria-label="Add subtask"
              className={`${CONTROL} placeholder:text-[var(--fg-muted)]`}
            />
          </form>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className={LABEL}>Notes</h3>
            <div className="flex p-0.5 rounded-md bg-[var(--bg-hover)]" role="group" aria-label="Notes mode">
              {(['Read', 'Edit'] as const).map((mode) => {
                const on = (mode === 'Edit') === editing;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setEditing(mode === 'Edit')}
                    className={`h-6 px-2.5 rounded text-[12px] font-medium transition-colors duration-150 ${
                      on
                        ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-sm'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>
          {editing ? (
            <textarea
              value={task.detail}
              onChange={(e) => updateTask(task.id, { detail: e.target.value })}
              rows={10}
              placeholder="Markdown: ## headings, - bullets, `code`, fenced blocks"
              aria-label="Task notes (Markdown)"
              className="w-full p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono text-[12px] leading-relaxed text-[var(--fg-primary)] resize-y transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:border-[var(--accent)] placeholder:text-[var(--fg-muted)]"
            />
          ) : task.detail.trim() ? (
            <Markdown source={task.detail} />
          ) : (
            <p className="text-[13px] text-[var(--fg-muted)]">No notes yet. Switch to Edit to add context an agent would need.</p>
          )}
        </section>
      </div>

      <footer className="flex items-center gap-2 px-4 py-3 shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => copyText(renderTaskContextMarkdown(task, state.objectives), `Agent context for ${task.id} copied`, pushToast)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-[13px] font-medium bg-[var(--ink-btn)] text-[var(--ink-btn-fg)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px"
        >
          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
          Copy Agent Context (MD)
        </button>
        <button
          type="button"
          onClick={() => (confirmDelete ? ws.deleteTask(task.id) : setConfirmDelete(true))}
          onBlur={() => setConfirmDelete(false)}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium transition-colors duration-150 active:translate-y-px ${
            confirmDelete
              ? 'bg-[var(--danger)] text-[var(--bg-surface)]'
              : 'text-[var(--danger)] hover:bg-[var(--danger-soft)]'
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          {confirmDelete ? 'Confirm' : 'Delete'}
        </button>
      </footer>
    </>
  );
}

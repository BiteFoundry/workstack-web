import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Inbox,
  Layers,
  ListPlus,
  Play,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import { PluginBadge, PriorityBadge } from '../components/Badges';
import { Markdown } from '../components/TaskInspector';
import { useWorkStack } from '../store/WorkStackContext';
import type { InboxItem, InboxItemStatus, PluginApp, PluginId } from '../types';

type PluginFilter = PluginId | 'all';

const STATUS_TABS: { id: InboxItemStatus; label: string }[] = [
  { id: 'unread', label: 'Unread' },
  { id: 'converted', label: 'Converted' },
  { id: 'dismissed', label: 'Dismissed' },
];

const CATEGORIES: PluginApp['category'][] = ['Comms', 'Issues', 'Knowledge'];

/** One fan-out pull: which apps were asked, which have answered, and the outcome once settled. */
interface Fanout {
  scope: PluginFilter;
  targets: PluginId[];
  resolved: PluginId[];
  startCount: number;
  settledMs: number | null;
}

const GHOST_BTN =
  'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] disabled:pointer-events-none disabled:opacity-50';

export function InboxView() {
  const { state, isPulling, pullPlugins, selectTask } = useWorkStack();
  const [pluginFilter, setPluginFilter] = useState<PluginFilter>('all');
  const [tab, setTab] = useState<InboxItemStatus>('unread');
  const [readingId, setReadingId] = useState<string | null>(null);
  const [handoffId, setHandoffId] = useState<string | null>(null);
  const [fanout, setFanout] = useState<Fanout | null>(null);
  const timers = useRef<number[]>([]);
  const seenIds = useRef<Set<string> | null>(null);

  if (seenIds.current === null) seenIds.current = new Set(state.inbox.map((i) => i.id));
  useEffect(() => {
    for (const i of state.inbox) seenIds.current?.add(i.id);
  }, [state.inbox]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    if (!readingId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setReadingId(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [readingId]);

  const plugins = state.plugins;
  const pluginById = new Map(plugins.map((p) => [p.id, p]));
  const taskIds = new Set(state.tasks.map((t) => t.id));

  const readingItem = readingId ? (state.inbox.find((i) => i.id === readingId) ?? null) : null;
  const readingPlugin = readingItem ? (pluginById.get(readingItem.pluginId) ?? null) : null;

  function openReader(id: string) {
    selectTask(null);
    setReadingId((cur) => (cur === id ? null : id));
  }

  const unreadByPlugin = new Map<PluginId, number>();
  for (const item of state.inbox) {
    if (item.status === 'unread') unreadByPlugin.set(item.pluginId, (unreadByPlugin.get(item.pluginId) ?? 0) + 1);
  }
  const totalUnread = [...unreadByPlugin.values()].reduce((a, b) => a + b, 0);

  const scoped = pluginFilter === 'all' ? state.inbox : state.inbox.filter((i) => i.pluginId === pluginFilter);
  const items = scoped.filter((i) => i.status === tab);
  const scopeName = pluginFilter === 'all' ? 'all plugins' : (pluginById.get(pluginFilter)?.name ?? pluginFilter);

  const pullingAll = isPulling && fanout?.scope === 'all';
  const isPending = (id: PluginId) => !!fanout && fanout.targets.includes(id) && !fanout.resolved.includes(id);
  const isFresh = (id: PluginId) => !!fanout && fanout.resolved.includes(id);

  async function runPull(scope: PluginFilter) {
    if (isPulling) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    const targets = scope === 'all' ? plugins : plugins.filter((p) => p.id === scope);
    const startedAt = performance.now();
    setFanout({ scope, targets: targets.map((p) => p.id), resolved: [], startCount: state.inbox.length, settledMs: null });
    // Each app answers on its own last measured latency, so the rail resolves fastest-first.
    timers.current = targets.map((p) =>
      window.setTimeout(
        () => setFanout((f) => (f && !f.resolved.includes(p.id) ? { ...f, resolved: [...f.resolved, p.id] } : f)),
        Math.min(p.lastPullMs ?? 200, 400),
      ),
    );
    await pullPlugins(scope === 'all' ? undefined : scope);
    timers.current.forEach((t) => window.clearTimeout(t));
    setFanout((f) => f && { ...f, resolved: f.targets, settledMs: Math.round(performance.now() - startedAt) });
    timers.current = [window.setTimeout(() => setFanout(null), 2600)];
  }

  const newCount = fanout ? Math.max(0, state.inbox.length - fanout.startCount) : 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-4 lg:px-6 lg:pt-6">
        <div className="mr-auto min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-[34px] leading-none text-[var(--fg-primary)]">Unified Inbox</h1>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent-soft)] px-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent)]">
              {totalUnread}
              <span className="sr-only"> unread</span>
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--fg-secondary)]">
            One triage queue across {plugins.length} BiteFoundry apps. Click any item to read in-app, convert to a task, or hand off to the CLI.
          </p>
        </div>

        <p aria-live="polite" className="text-xs tabular-nums text-[var(--fg-muted)]">
          {fanout?.settledMs != null &&
            `${fanout.targets.length} app${fanout.targets.length > 1 ? 's' : ''} · ${fanout.settledMs}ms · ${newCount} new`}
        </p>

        <button
          type="button"
          onClick={() => runPull('all')}
          disabled={isPulling}
          className="inline-flex h-9 min-w-[10.5rem] items-center justify-center gap-2 rounded-lg bg-[var(--ink-btn)] px-3.5 text-[13px] font-medium text-[var(--ink-btn-fg)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px disabled:cursor-progress disabled:opacity-80"
        >
          <RefreshCw
            className={`h-4 w-4 ${pullingAll ? 'animate-spin motion-reduce:animate-none' : ''}`}
            strokeWidth={2}
            aria-hidden="true"
          />
          {pullingAll ? `Pulling ${plugins.length} apps…` : 'Pull All Plugins'}
        </button>
      </header>

      {/* Fan-out meter: one segment per app, filled in its own color as that app answers. */}
      <div
        aria-hidden="true"
        className="mx-4 mt-4 grid h-0.5 gap-1 lg:mx-6"
        style={{ gridTemplateColumns: `repeat(${plugins.length}, minmax(0, 1fr))` }}
      >
        {plugins.map((p) => (
          <span
            key={p.id}
            className={`overflow-hidden rounded-full transition-colors duration-200 ${
              fanout?.targets.includes(p.id) ? 'bg-[var(--border-subtle)]' : 'bg-transparent'
            }`}
          >
            <span
              className={`block h-full origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
                isFresh(p.id) ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: p.color }}
            />
          </span>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4 pt-4 lg:flex-row lg:gap-6 lg:px-6 lg:pb-6">
        <nav aria-label="Filter by plugin" className="-mx-4 shrink-0 overflow-x-auto px-4 lg:mx-0 lg:w-56 lg:overflow-y-auto lg:px-0">
          <ul className="flex gap-1.5 lg:flex-col lg:gap-0.5">
            <RailItem
              active={pluginFilter === 'all'}
              label="All Plugins"
              icon={<Layers className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
              unread={totalUnread}
              onSelect={() => setPluginFilter('all')}
            />
            {CATEGORIES.map((cat) => (
              <Fragment key={cat}>
                <li className="hidden px-2 pb-1 pt-3 text-[11px] font-medium text-[var(--fg-muted)] lg:block">{cat}</li>
                {plugins
                  .filter((p) => p.category === cat)
                  .map((p) => (
                    <RailItem
                      key={p.id}
                      active={pluginFilter === p.id}
                      label={p.name}
                      icon={<span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden="true" />}
                      unread={unreadByPlugin.get(p.id) ?? 0}
                      latency={p.lastPullMs}
                      pullTitle={`${p.pullCommand}${p.lastPullAt ? ` · last pull ${p.lastPullAt}` : ''}`}
                      pending={isPending(p.id)}
                      fresh={isFresh(p.id)}
                      pullDisabled={isPulling}
                      onSelect={() => setPluginFilter(p.id)}
                      onPull={() => runPull(p.id)}
                    />
                  ))}
              </Fragment>
            ))}
          </ul>
        </nav>

        <section aria-label="Inbox items" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div role="group" aria-label="Filter by status" className="flex gap-5 border-b border-[var(--border-subtle)]">
            {STATUS_TABS.map((t) => {
              const active = tab === t.id;
              const count = scoped.filter((i) => i.status === t.id).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(t.id)}
                  className={`-mb-px inline-flex h-9 items-center gap-1.5 border-b-2 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? 'border-[var(--accent)] text-[var(--fg-primary)]'
                      : 'border-transparent text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  {t.label}
                  <span className="text-xs tabular-nums text-[var(--fg-muted)]">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
            {items.length === 0 ? (
              <EmptyState
                tab={tab}
                scopeName={scopeName}
                binary={pluginFilter === 'all' ? null : (pluginById.get(pluginFilter)?.binary ?? null)}
                pullDisabled={isPulling}
                onPull={() => runPull(pluginFilter)}
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {items.map((item) => {
                  const plugin = pluginById.get(item.pluginId);
                  if (!plugin) return null;
                  return (
                    <InboxRow
                      key={item.id}
                      item={item}
                      plugin={plugin}
                      isNew={!seenIds.current?.has(item.id)}
                      reading={readingId === item.id}
                      taskExists={item.convertedTaskId !== null && taskIds.has(item.convertedTaskId)}
                      handoffOpen={handoffId === item.id}
                      onRead={() => openReader(item.id)}
                      onToggleHandoff={() => setHandoffId((cur) => (cur === item.id ? null : item.id))}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {readingItem && readingPlugin && (
          <InboxReaderPane
            key={readingItem.id}
            item={readingItem}
            plugin={readingPlugin}
            taskExists={readingItem.convertedTaskId !== null && taskIds.has(readingItem.convertedTaskId)}
            onClose={() => setReadingId(null)}
          />
        )}
      </div>
    </div>
  );
}

function RailItem({
  active,
  label,
  icon,
  unread,
  latency,
  pullTitle,
  pending = false,
  fresh = false,
  pullDisabled = false,
  onSelect,
  onPull,
}: {
  active: boolean;
  label: string;
  icon: ReactNode;
  unread: number;
  latency?: number | null;
  pullTitle?: string;
  pending?: boolean;
  fresh?: boolean;
  pullDisabled?: boolean;
  onSelect: () => void;
  onPull?: () => void;
}) {
  return (
    <li className="shrink-0">
      <div
        className={`flex items-center rounded-full border transition-colors duration-150 lg:rounded-md lg:border-transparent ${
          active
            ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--fg-primary)]'
            : 'border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]'
        }`}
      >
        <button
          type="button"
          aria-pressed={active}
          onClick={onSelect}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-3 pr-3 text-[13px] lg:pl-2 lg:pr-1"
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
            {pending ? (
              <RefreshCw className="h-3 w-3 animate-spin text-[var(--fg-muted)] motion-reduce:animate-none" strokeWidth={2} aria-hidden="true" />
            ) : (
              icon
            )}
          </span>
          <span className="truncate font-medium">{label}</span>
          {unread > 0 && (
            <span className="rounded-full bg-[var(--bg-hover)] px-1.5 text-[11px] font-medium tabular-nums text-[var(--fg-secondary)]">
              {unread}
            </span>
          )}
          {latency !== undefined && (
            <span
              className={`ml-auto hidden font-mono text-[11px] tabular-nums transition-colors duration-200 lg:inline ${
                fresh ? 'text-[var(--accent)]' : 'text-[var(--fg-muted)]'
              }`}
            >
              {pending ? 'pulling' : latency === null ? '—' : `${latency}ms`}
            </span>
          )}
        </button>
        {onPull && (
          <button
            type="button"
            onClick={onPull}
            disabled={pullDisabled}
            aria-label={`Pull ${label}`}
            title={pullTitle}
            className="mr-1 hidden h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] disabled:opacity-40 lg:inline-flex"
          >
            <RefreshCw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

function InboxRow({
  item,
  plugin,
  isNew,
  reading,
  taskExists,
  handoffOpen,
  onRead,
  onToggleHandoff,
}: {
  item: InboxItem;
  plugin: PluginApp;
  isNew: boolean;
  reading: boolean;
  taskExists: boolean;
  handoffOpen: boolean;
  onRead: () => void;
  onToggleHandoff: () => void;
}) {
  const { convertInboxItem, dismissInboxItem, restoreInboxItem, selectTask } = useWorkStack();
  // Decided once at mount: only rows that arrived from a pull animate in, not rows revealed by a tab switch.
  const [enter] = useState(isNew);

  return (
    <li
      className={`border-l-2 px-4 py-3 transition-colors duration-150 ${enter ? 'ws-enter' : ''} ${
        reading
          ? 'border-l-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-l-transparent hover:bg-[var(--bg-hover)]'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={reading}
        onClick={onRead}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onRead();
          }
        }}
        className="cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <PluginBadge pluginId={item.pluginId} />
          <span className="min-w-0 truncate font-mono text-[11px] text-[var(--fg-muted)]">{item.externalRef}</span>
          <span className="ml-auto flex items-center gap-2">
            <PriorityBadge priority={item.priorityHint} />
            <span className="whitespace-nowrap text-[11px] tabular-nums text-[var(--fg-muted)]">{item.receivedAt}</span>
          </span>
        </div>

        <h3 className="mt-1.5 text-sm font-medium leading-snug text-[var(--fg-primary)] [text-wrap:pretty]">{item.title}</h3>
        <p className="mt-0.5 line-clamp-2 max-w-[75ch] text-[13px] leading-relaxed text-[var(--fg-secondary)]">
          <span className="font-medium text-[var(--fg-primary)]">{item.sender}</span>
          <span className="text-[var(--fg-muted)]"> · </span>
          {item.snippet}
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onRead}
          aria-pressed={reading}
          className={`${GHOST_BTN} ${reading ? 'bg-[var(--bg-active)] text-[var(--fg-primary)]' : ''}`}
        >
          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          {reading ? 'Reading' : 'Peek'}
        </button>

        {item.status === 'converted' ? (
          item.convertedTaskId && taskExists ? (
            <button type="button" onClick={() => selectTask(item.convertedTaskId)} className={GHOST_BTN}>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Open <span className="font-mono">{item.convertedTaskId}</span>
            </button>
          ) : (
            <span className="px-2 text-xs text-[var(--fg-muted)]">Converted task was deleted</span>
          )
        ) : (
          <button
            type="button"
            onClick={() => convertInboxItem(item.id)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-medium text-[var(--accent)] transition-colors duration-150 hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
          >
            <ListPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Convert to Task
          </button>
        )}

        <button
          type="button"
          aria-expanded={handoffOpen}
          onClick={onToggleHandoff}
          className={`${GHOST_BTN} ${handoffOpen ? 'bg-[var(--bg-active)] text-[var(--fg-primary)]' : ''}`}
        >
          <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          CLI Handoff
        </button>

        {item.status === 'unread' && (
          <button type="button" onClick={() => dismissInboxItem(item.id)} className={GHOST_BTN}>
            <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Dismiss
          </button>
        )}
        {item.status === 'dismissed' && (
          <button type="button" onClick={() => restoreInboxItem(item.id)} className={GHOST_BTN}>
            <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Restore
          </button>
        )}
      </div>

      {handoffOpen && <HandoffStrip item={item} plugin={plugin} />}
    </li>
  );
}

function InboxReaderPane({
  item,
  plugin,
  taskExists,
  onClose,
}: {
  item: InboxItem;
  plugin: PluginApp;
  taskExists: boolean;
  onClose: () => void;
}) {
  const { convertInboxItem, dismissInboxItem, restoreInboxItem, selectTask } = useWorkStack();
  const [showHandoff, setShowHandoff] = useState(false);

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" onClick={onClose} aria-hidden="true" />
      <aside
        aria-label={`Reader: ${item.title}`}
        className="ws-enter fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col bg-[var(--bg-surface)] shadow-[var(--shadow-overlay)] xl:static xl:z-auto xl:w-[400px] xl:max-w-none xl:shrink-0 xl:rounded-xl xl:border xl:border-[var(--border-subtle)] xl:shadow-[var(--shadow-card)]"
      >
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-4">
          <PluginBadge pluginId={item.pluginId} />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--fg-muted)]">{item.externalRef}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reader"
            className="grid h-7 w-7 place-items-center rounded-md text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
              <span className="font-medium text-[var(--fg-secondary)]">{item.sender}</span>
              <span>·</span>
              <span className="tabular-nums">{item.receivedAt}</span>
              <span className="ml-auto">
                <PriorityBadge priority={item.priorityHint} />
              </span>
            </div>
            <h2 className="text-[15px] font-semibold leading-snug text-[var(--fg-primary)] [text-wrap:pretty]">{item.title}</h2>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <Markdown source={item.body ?? item.snippet} />
          </div>

          {showHandoff && <HandoffStrip item={item} plugin={plugin} />}
        </div>

        <footer className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] px-4 py-3">
          {item.status === 'converted' ? (
            item.convertedTaskId && taskExists ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  selectTask(item.convertedTaskId);
                }}
                className={GHOST_BTN}
              >
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Open <span className="font-mono">{item.convertedTaskId}</span>
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                convertInboxItem(item.id);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[var(--ink-btn)] px-2.5 text-xs font-medium text-[var(--ink-btn-fg)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)]"
            >
              <ListPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Convert to Task
            </button>
          )}

          <button
            type="button"
            aria-expanded={showHandoff}
            onClick={() => setShowHandoff((s) => !s)}
            className={`${GHOST_BTN} ${showHandoff ? 'bg-[var(--bg-active)] text-[var(--fg-primary)]' : ''}`}
          >
            <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Open in {plugin.name}
          </button>

          {item.url && (
            <a href={item.url} target="_blank" rel="noreferrer" className={GHOST_BTN}>
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Open URL
            </a>
          )}

          {item.status === 'unread' && (
            <button
              type="button"
              onClick={() => {
                dismissInboxItem(item.id);
                onClose();
              }}
              className={`${GHOST_BTN} ml-auto`}
            >
              <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Dismiss
            </button>
          )}
          {item.status === 'dismissed' && (
            <button type="button" onClick={() => restoreInboxItem(item.id)} className={`${GHOST_BTN} ml-auto`}>
              <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Restore
            </button>
          )}
        </footer>
      </aside>
    </>
  );
}

function HandoffStrip({ item, plugin }: { item: InboxItem; plugin: PluginApp }) {
  const { addWorklog, pushToast } = useWorkStack();
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState(false);
  const command = `${plugin.handoffCommand} ${item.handoffArgs}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast('Clipboard is blocked here. Select the command and copy it manually.', 'error');
    }
  }

  function runInTerminal() {
    addWorklog(`Handoff to ${plugin.binary}: ${item.handoffArgs}`, { taskId: item.convertedTaskId, kind: 'handoff' });
    setLogged(true);
  }

  return (
    <div className="ws-enter mt-3 overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <p className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--fg-muted)]">
        <Terminal className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        Mode A handoff: WorkStack suspends and {plugin.binary} takes the terminal until you exit.
      </p>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-0.5 font-mono text-xs text-[var(--fg-primary)]">
          <span className="select-none text-[var(--fg-muted)]">$ </span>
          {command}
        </code>
        <button type="button" onClick={copy} className={GHOST_BTN}>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={runInTerminal} disabled={logged} className={GHOST_BTN}>
          {logged ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          {logged ? 'Logged to worklog' : 'Run in Terminal'}
        </button>
      </div>
    </div>
  );
}

function EmptyState({
  tab,
  scopeName,
  binary,
  pullDisabled,
  onPull,
}: {
  tab: InboxItemStatus;
  scopeName: string;
  binary: string | null;
  pullDisabled: boolean;
  onPull: () => void;
}) {
  const copy: Record<InboxItemStatus, { title: string; body: string }> = {
    unread: {
      title: `Inbox zero for ${scopeName}`,
      body: `Click Pull to fetch latest items${binary ? ` from ${binary}` : ' from every app'}.`,
    },
    converted: {
      title: `Nothing converted from ${scopeName} yet`,
      body: 'Convert an unread item and it becomes a task on the Board.',
    },
    dismissed: {
      title: `Nothing dismissed from ${scopeName}`,
      body: 'Dismissed items land here and can be restored at any time.',
    },
  };

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <Inbox className="h-6 w-6 text-[var(--fg-muted)]" strokeWidth={1.5} aria-hidden="true" />
      <div>
        <p className="text-sm font-medium text-[var(--fg-primary)]">{copy[tab].title}</p>
        <p className="mt-1 text-xs text-[var(--fg-secondary)]">{copy[tab].body}</p>
      </div>
      {tab === 'unread' && (
        <button type="button" onClick={onPull} disabled={pullDisabled} className={`${GHOST_BTN} border border-[var(--border-subtle)]`}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          Pull {scopeName}
        </button>
      )}
    </div>
  );
}

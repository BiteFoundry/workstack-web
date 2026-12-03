import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Copy,
  Flag,
  Goal,
  Inbox,
  Plug,
  RefreshCw,
  RotateCcw,
  Search,
  SquareKanban,
  SunMoon,
  Target,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatusIcon } from './Badges';
import { BUILTIN_PLUGINS } from '../data/demoSeed';
import { objectiveProgress, renderWeeklyReportMarkdown } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { ViewId } from '../types';

export const VIEWS: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'focus', label: 'Focus', icon: Target },
  { id: 'board', label: 'Board', icon: SquareKanban },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'review', label: 'Review', icon: CalendarCheck },
  { id: 'objectives', label: 'Objectives', icon: Goal },
];

interface PaletteItem {
  id: string;
  group: 'Views' | 'Actions' | 'Tasks' | 'Inbox' | 'Objectives';
  label: string;
  meta: string;
  icon: React.ReactNode;
  run: () => void;
}

const ICON = 'w-4 h-4 text-[var(--fg-muted)]';

export function CommandPalette({
  open,
  onClose,
  onOpenBridge,
}: {
  open: boolean;
  onClose: () => void;
  onOpenBridge: () => void;
}) {
  if (!open) return null;
  return <PalettePanel onClose={onClose} onOpenBridge={onOpenBridge} />;
}

function PalettePanel({ onClose, onOpenBridge }: { onClose: () => void; onOpenBridge: () => void }) {
  const ws = useWorkStack();
  const { state } = ws;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const goTo = (view: ViewId) => () => ws.setActiveView(view);
    const copyWeekly = () =>
      navigator.clipboard.writeText(renderWeeklyReportMarkdown(state.tasks, state.objectives, state.worklogs)).then(
        () => ws.pushToast('Weekly report copied as Markdown', 'success'),
        () => ws.pushToast('Clipboard blocked by the browser. Try again from a focused tab.', 'error'),
      );
    return [
      ...VIEWS.map((v, i) => ({
        id: `view-${v.id}`,
        group: 'Views' as const,
        label: v.label,
        meta: String(i + 1),
        icon: <v.icon className={ICON} strokeWidth={1.75} />,
        run: goTo(v.id),
      })),
      ...(
        [
          ['pull', 'Pull All Plugins', `${BUILTIN_PLUGINS.length} apps`, RefreshCw, () => void ws.pullPlugins()],
          ['theme', 'Toggle Theme', state.theme === 'dark' ? 'Light' : 'Dark', SunMoon, ws.toggleTheme],
          ['reset', 'Reset Demo Workspace', 'Local only', RotateCcw, ws.resetDemo],
          ['bridge', 'Connect Live WorkStack API', state.liveBridge.status === 'connected' ? 'Connected' : 'Demo', Plug, onOpenBridge],
          ['weekly', 'Copy Weekly Report', 'Markdown', Copy, copyWeekly],
        ] as const
      ).map(([id, label, meta, Icon, run]) => ({
        id: `act-${id}`,
        group: 'Actions' as const,
        label,
        meta,
        icon: <Icon className={ICON} strokeWidth={1.75} />,
        run,
      })),
      ...state.tasks.map((t) => ({
        id: `task-${t.id}`,
        group: 'Tasks' as const,
        label: t.title,
        meta: t.id,
        icon: <StatusIcon status={t.status} />,
        run: () => {
          ws.setActiveView('focus');
          ws.selectTask(t.id);
        },
      })),
      ...state.inbox
        .filter((i) => i.status === 'unread')
        .map((i) => ({
          id: `inbox-${i.id}`,
          group: 'Inbox' as const,
          label: i.title,
          meta: BUILTIN_PLUGINS.find((p) => p.id === i.pluginId)?.name ?? i.pluginId,
          icon: <Inbox className={ICON} strokeWidth={1.75} />,
          run: goTo('inbox'),
        })),
      ...state.objectives.map((o) => ({
        id: `obj-${o.id}`,
        group: 'Objectives' as const,
        label: `${o.id} ${o.title}`,
        meta: `${objectiveProgress(o)}%`,
        icon: <Flag className={ICON} strokeWidth={1.75} />,
        run: goTo('objectives'),
      })),
    ];
  }, [ws, state, onOpenBridge]);

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return items;
    return items.filter((item) => {
      const hay = `${item.label} ${item.meta} ${item.group}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [items, query]);

  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, results]);

  function runItem(item: PaletteItem) {
    onClose();
    item.run();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + results.length) % results.length);
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      runItem(results[activeIndex]);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] bg-black/50" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        className="ws-enter w-full max-w-[600px] overflow-hidden rounded-xl bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" strokeWidth={1.75} aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search views, actions, tasks, inbox, objectives"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results[activeIndex] ? `palette-${results[activeIndex].id}` : undefined}
            className="flex-1 min-w-0 bg-transparent text-[14px] text-[var(--fg-primary)] outline-none focus-visible:outline-none placeholder:text-[var(--fg-muted)]"
          />
          <kbd className="h-5 px-1.5 rounded border border-[var(--border-subtle)] text-[11px] leading-5 text-[var(--fg-muted)]">Esc</kbd>
        </div>
        <div id="palette-results" role="listbox" ref={listRef} className="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
          {results.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] text-[var(--fg-muted)]">
              No matches for "{query}". Try a task ID like T-0003 or a view name.
            </p>
          )}
          {results.map((item, i) => (
            <div key={item.id} role="presentation">
              {(i === 0 || results[i - 1].group !== item.group) && (
                <div role="presentation" className="px-2.5 pt-2.5 pb-1 text-[11px] font-medium text-[var(--fg-muted)]">{item.group}</div>
              )}
              <div
                id={`palette-${item.id}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseMove={() => i !== activeIndex && setActive(i)}
                onClick={() => runItem(item)}
                className={`flex items-center gap-2.5 h-9 px-2.5 rounded-md cursor-pointer transition-colors duration-150 ${
                  i === activeIndex ? 'bg-[var(--bg-active)]' : ''
                }`}
              >
                <span className="grid place-items-center w-4 shrink-0">{item.icon}</span>
                <span className="flex-1 min-w-0 truncate text-[13px] text-[var(--fg-primary)]">{item.label}</span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{item.meta}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

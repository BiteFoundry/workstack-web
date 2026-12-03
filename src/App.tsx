import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, CircleHelp, Info, Layers, Moon, QrCode, RefreshCw, RotateCcw, Search, Sun } from 'lucide-react';
import { CommandPalette, VIEWS } from './components/CommandPalette';
import { LiveApiDialog } from './components/LiveApiDialog';
import { QrShareModal, SidebarQrCard } from './components/QrShareModal';
import { QuickAddBar } from './components/QuickAddBar';
import { TaskInspector } from './components/TaskInspector';
import { useWorkStack } from './store/WorkStackContext';
import { BoardView } from './views/BoardView';
import { FocusView } from './views/FocusView';
import { InboxView } from './views/InboxView';
import { ObjectivesView } from './views/ObjectivesView';
import { ReviewView } from './views/ReviewView';
import type { ViewId } from './types';

const MOD_K = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
const SHORTCUTS: [string, string[]][] = [
  ['Switch view', ['1', '–', '5']],
  ['Add task', ['A']],
  ['Command palette', [MOD_K]],
  ['Close / deselect', ['Esc']],
  ['This list', ['?']],
];
const KBD = 'inline-flex items-center h-5 px-1.5 rounded border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--fg-muted)]';
const RAIL_BTN =
  'flex items-center gap-2 h-8 px-2.5 rounded-md text-[12px] text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)] disabled:opacity-50 disabled:pointer-events-none';

function isTyping(target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

function BrandMark() {
  return (
    <span className="grid place-items-center w-7 h-7 shrink-0 rounded-md bg-[var(--fg-primary)] text-[var(--bg-canvas)]">
      <Layers className="w-4 h-4" strokeWidth={2} />
    </span>
  );
}

export default function App() {
  const ws = useWorkStack();
  const { state, toasts, isPulling, setActiveView, selectTask } = ws;
  const quickAddRef = useRef<HTMLInputElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const focusQuickAdd = () => quickAddRef.current?.focus();
  const unread = state.inbox.filter((i) => i.status === 'unread').length;
  const counts: Partial<Record<ViewId, number>> = {
    focus: state.tasks.filter((t) => t.status !== 'done').length,
    board: state.tasks.filter((t) => t.status === 'started').length,
    inbox: unread,
  };
  const bridge = state.liveBridge;
  const bridgeDot =
    bridge.status === 'connected' ? 'bg-[var(--accent)]' : bridge.status === 'error' ? 'bg-[var(--danger)]' : 'bg-[var(--fg-muted)]';

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        else if (qrOpen) setQrOpen(false);
        else if (bridgeOpen) setBridgeOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (isTyping(e.target)) e.target.blur();
        else if (state.selectedTaskId) selectTask(null);
        return;
      }
      if (paletteOpen || qrOpen || bridgeOpen || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= VIEWS.length) setActiveView(VIEWS[n - 1].id);
      else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        quickAddRef.current?.focus();
      } else if (e.key === '?') setHelpOpen((o) => !o);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, qrOpen, bridgeOpen, helpOpen, state.selectedTaskId, selectTask, setActiveView]);

  const view = {
    focus: <FocusView onFocusQuickAdd={focusQuickAdd} />,
    board: <BoardView />,
    inbox: <InboxView />,
    review: <ReviewView />,
    objectives: <ObjectivesView />,
  }[state.activeView];

  return (
    <div className="flex h-full bg-[var(--bg-canvas)] text-[var(--fg-primary)]">
      <aside className="hidden md:flex flex-col w-[228px] shrink-0 bg-[var(--bg-rail)] border-r border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 h-14 px-4 shrink-0">
          <BrandMark />
          <div className="leading-tight">
            <div className="text-[13px] font-semibold">WorkStack</div>
            <div className="text-[11px] text-[var(--fg-muted)]">BiteFoundry</div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-6">
          <nav aria-label="Views" className="space-y-0.5">
            {VIEWS.map((v, i) => {
              const active = state.activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveView(v.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center gap-2.5 w-full h-9 px-2.5 rounded-lg text-[13px] transition-[background-color,color,box-shadow] duration-150 ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] font-semibold shadow-[var(--shadow-card)]'
                      : 'text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]'
                  }`}
                >
                  <v.icon className={`w-4 h-4 ${active ? 'text-[var(--accent)]' : ''}`} strokeWidth={1.75} />
                  <span className="flex-1 text-left">{v.label}</span>
                  {counts[v.id] ? (
                    <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">{counts[v.id]}</span>
                  ) : null}
                  <kbd className="w-3 font-mono text-[11px] text-[var(--fg-muted)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                    {i + 1}
                  </kbd>
                </button>
              );
            })}
          </nav>

          <section aria-labelledby="plugins-heading">
            <div className="flex items-center justify-between h-7 pl-2.5 pr-1">
              <h2 id="plugins-heading" className="text-[12px] font-medium text-[var(--fg-muted)]">
                Plugins{' '}
                <span className="font-mono tabular-nums">
                  {state.plugins.filter((p) => p.installed).length}/{state.plugins.length}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => void ws.pullPlugins()}
                disabled={isPulling}
                aria-label="Pull all plugins"
                title="Pull all plugins"
                className="grid place-items-center w-6 h-6 rounded text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] disabled:pointer-events-none"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? 'animate-spin' : ''}`} strokeWidth={1.75} />
              </button>
            </div>
            <ul>
              {state.plugins.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => void ws.pullPlugins(p.id)}
                    disabled={isPulling}
                    title={`Pull ${p.name} · ${p.pullCommand}`}
                    className="flex items-center gap-2 w-full h-6 px-2.5 rounded text-[12px] transition-colors duration-150 hover:bg-[var(--bg-hover)] disabled:pointer-events-none"
                  >
                    <span
                      className="w-1.5 h-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.installed ? p.color : 'var(--border-strong)' }}
                      aria-hidden="true"
                    />
                    <span className="flex-1 min-w-0 truncate text-left text-[var(--fg-secondary)]">{p.name}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">
                      {p.lastPullMs !== null ? `${p.lastPullMs}ms` : 'never'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="p-2.5 space-y-2 border-t border-[var(--border-subtle)]">
          <SidebarQrCard onExpand={() => setQrOpen(true)} />
          <div className="space-y-0.5">
            <button type="button" onClick={() => setBridgeOpen(true)} className={`${RAIL_BTN} w-full`}>
              <span className={`w-2 h-2 shrink-0 rounded-full ${bridgeDot}`} aria-hidden="true" />
              <span className="flex-1 text-left">{bridge.status === 'connected' ? 'Live API' : 'Demo Mode'}</span>
              <span className="text-[var(--fg-muted)]">
                {bridge.status === 'connected' ? 'Connected' : bridge.status === 'error' ? 'Error' : 'Connect'}
              </span>
            </button>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => (confirmReset ? (ws.resetDemo(), setConfirmReset(false)) : setConfirmReset(true))}
                onBlur={() => setConfirmReset(false)}
                className={`${RAIL_BTN} flex-1 ${confirmReset ? 'text-[var(--danger)] hover:text-[var(--danger)]' : ''}`}
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                {confirmReset ? 'Click again to reset' : 'Reset Demo'}
              </button>
              <button
                type="button"
                onClick={ws.toggleTheme}
                aria-label={state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className={`${RAIL_BTN} w-8 justify-center px-0`}
              >
                {state.theme === 'dark' ? <Sun className="w-4 h-4" strokeWidth={1.75} /> : <Moon className="w-4 h-4" strokeWidth={1.75} />}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex flex-col flex-1 min-w-0">
        <header className="flex items-center gap-2 h-14 px-3 sm:px-5 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-sm">
          <span className="md:hidden">
            <BrandMark />
          </span>
          <div className="flex flex-1 min-w-0 max-w-[700px]">
            <QuickAddBar inputRef={quickAddRef} defaultStatus={state.activeView === 'inbox' ? 'inbox' : 'ready'} />
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="Show QR code for live demo"
            title="Show scannable QR code"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--fg-primary)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <QrCode className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.85} />
            <span className="hidden sm:inline">Share QR</span>
          </button>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
            className="inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--fg-secondary)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]"
          >
            <Search className="w-4 h-4" strokeWidth={1.75} />
            <kbd className="hidden sm:inline font-mono text-[11px] text-[var(--fg-muted)]">{MOD_K}</kbd>
          </button>
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setHelpOpen((o) => !o)}
              aria-expanded={helpOpen}
              aria-label="Keyboard shortcuts"
              className="grid place-items-center w-9 h-9 rounded-md text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]"
            >
              <CircleHelp className="w-4 h-4" strokeWidth={1.75} />
            </button>
            {helpOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setHelpOpen(false)} aria-hidden="true" />
                <div className="ws-enter absolute right-0 top-11 z-50 w-60 p-1.5 rounded-lg bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)]">
                  <h2 className="px-2 pt-1 pb-1.5 text-[12px] font-medium text-[var(--fg-muted)]">Keyboard shortcuts</h2>
                  {SHORTCUTS.map(([label, keys]) => (
                    <div key={label} className="flex items-center justify-between h-8 px-2 text-[13px] text-[var(--fg-secondary)]">
                      {label}
                      <span className="flex items-center gap-1">
                        {keys.map((k) => (k === '–' ? <span key={k} className="text-[var(--fg-muted)]">–</span> : <kbd key={k} className={KBD}>{k}</kbd>))}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          <main className="flex-1 min-w-0 overflow-y-auto pb-16 md:pb-0">{view ?? <FocusView onFocusQuickAdd={focusQuickAdd} />}</main>
          <TaskInspector />
        </div>
      </div>

      <nav aria-label="Views" className="md:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 h-14 border-t border-[var(--border-subtle)] bg-[var(--bg-rail)]">
        {VIEWS.map((v) => {
          const active = state.activeView === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setActiveView(v.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 active:bg-[var(--bg-active)] ${
                active ? 'text-[var(--fg-primary)] font-medium' : 'text-[var(--fg-muted)]'
              }`}
            >
              <v.icon className={`w-5 h-5 ${active ? 'text-[var(--accent)]' : ''}`} strokeWidth={1.75} />
              {v.label}
              {v.id === 'inbox' && unread > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-1.5 min-w-4 h-4 px-1 rounded-full bg-[var(--fg-primary)] font-mono text-[10px] leading-4 tabular-nums text-[var(--bg-canvas)]">
                  {unread}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onOpenBridge={() => setBridgeOpen(true)} />
      <LiveApiDialog open={bridgeOpen} onClose={() => setBridgeOpen(false)} />
      <QrShareModal open={qrOpen} onClose={() => setQrOpen(false)} />

      <div
        role="status"
        aria-live="polite"
        className={`fixed right-4 bottom-20 md:bottom-4 z-[60] flex flex-col items-end gap-2 pointer-events-none ${state.selectedTaskId ? 'xl:right-[396px]' : ''}`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="ws-enter pointer-events-auto flex items-center gap-2 max-w-[360px] px-3 py-2 rounded-lg bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)] text-[13px] text-[var(--fg-primary)]"
          >
            {t.tone === 'success' ? (
              <CircleCheck className="w-4 h-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
            ) : t.tone === 'error' ? (
              <CircleAlert className="w-4 h-4 shrink-0 text-[var(--danger)]" strokeWidth={1.75} />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" strokeWidth={1.75} />
            )}
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}

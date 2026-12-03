import { useState } from 'react';
import { Copy, LoaderCircle, Plug, Unplug, X } from 'lucide-react';
import { useWorkStack } from '../store/WorkStackContext';

const SERVE_CMD = 'bitefoundry-workstack serve --port 8795';
const FIELD =
  'w-full h-9 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-mono text-[var(--fg-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:border-[var(--accent)] placeholder:text-[var(--fg-muted)]';

export function LiveApiDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <BridgePanel onClose={onClose} />;
}

function BridgePanel({ onClose }: { onClose: () => void }) {
  const { state, testLiveBridge, configureLiveBridge, pushToast } = useWorkStack();
  const bridge = state.liveBridge;
  const [baseUrl, setBaseUrl] = useState(bridge.baseUrl || 'http://127.0.0.1:8795');
  const [token, setToken] = useState(bridge.token);
  const [busy, setBusy] = useState(false);
  const connected = bridge.status === 'connected';

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await testLiveBridge(baseUrl, token);
    setBusy(false);
  }

  function disconnect() {
    configureLiveBridge({ enabled: false, status: 'disconnected', token: '', lastError: null });
    setToken('');
    pushToast('Disconnected. Back on the local demo workspace.', 'info');
  }

  const statusLine = connected
    ? `Connected · synced ${new Date(bridge.lastSyncAt ?? Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : bridge.status === 'error'
      ? `Could not connect: ${bridge.lastError ?? 'unknown error'}. Check the URL, token, and that serve is running.`
      : 'Not connected. Running in Demo Mode.';
  const dot = connected ? 'bg-[var(--accent)]' : bridge.status === 'error' ? 'bg-[var(--danger)]' : 'bg-[var(--fg-muted)]';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh] bg-black/50" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bridge-title"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        className="ws-enter w-full max-w-[440px] rounded-xl bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 id="bridge-title" className="text-[15px] font-semibold text-[var(--fg-primary)]">
            Live WorkStack API
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid place-items-center w-7 h-7 rounded-md text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <p className="px-5 mt-1 text-[13px] leading-relaxed text-[var(--fg-secondary)]">
          Point this page at a running WorkStack instance to load its tasks. Start one locally with:
        </p>
        <div className="mx-5 mt-2.5 flex items-center gap-2 h-9 pl-3 pr-1 rounded-md bg-[var(--bg-hover)]">
          <code className="flex-1 min-w-0 truncate text-[12px] text-[var(--fg-primary)]">{SERVE_CMD}</code>
          <button
            type="button"
            aria-label="Copy serve command"
            onClick={() =>
              navigator.clipboard.writeText(SERVE_CMD).then(
                () => pushToast('Serve command copied', 'success'),
                () => pushToast('Clipboard blocked by the browser', 'error'),
              )
            }
            className="grid place-items-center w-7 h-7 rounded text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-active)] hover:text-[var(--fg-primary)]"
          >
            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={connect} className="px-5 pt-4 space-y-3">
          <label className="block">
            <span className="block mb-1 text-[12px] font-medium text-[var(--fg-secondary)]">Base URL</span>
            <input
              autoFocus
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://127.0.0.1:8795"
              spellCheck={false}
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="block mb-1 text-[12px] font-medium text-[var(--fg-secondary)]">Bearer token (optional)</span>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Leave empty for loopback keyless mode"
              autoComplete="off"
              className={FIELD}
            />
          </label>

          <div className="flex items-start gap-2 text-[12px] leading-relaxed text-[var(--fg-secondary)]" role="status">
            <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
            <span className={bridge.status === 'error' ? 'text-[var(--danger)]' : undefined}>{statusLine}</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            {connected && (
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)] active:bg-[var(--bg-active)]"
              >
                <Unplug className="w-3.5 h-3.5" strokeWidth={1.75} />
                Disconnect
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !baseUrl.trim()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:translate-y-px disabled:opacity-50 disabled:pointer-events-none"
            >
              {busy ? (
                <LoaderCircle className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
              ) : (
                <Plug className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              {busy ? 'Connecting' : connected ? 'Reconnect' : 'Connect'}
            </button>
          </div>
        </form>

        <p className="mx-5 mt-4 mb-5 pt-3 border-t border-[var(--border-subtle)] text-[12px] leading-relaxed text-[var(--fg-muted)]">
          Demo Mode runs isolated in this browser via localStorage. Nothing leaves the page until you connect.
        </p>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Maximize2, QrCode, X } from 'lucide-react';
import { encode } from 'uqr';
import { useWorkStack } from '../store/WorkStackContext';

export const PUBLIC_APP_URL = 'https://workstack-web.replit.app';

export function getShareUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_APP_URL;
  const { protocol, hostname, origin } = window.location;
  if (protocol === 'https:' && hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
    return origin;
  }
  return PUBLIC_APP_URL;
}

export function QrCodeSvg({
  value,
  size = 240,
  className = '',
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const { modules, path } = useMemo(() => {
    const result = encode(value, { ecc: 'M', border: 2 });
    const parts: string[] = [];
    for (let y = 0; y < result.size; y++) {
      for (let x = 0; x < result.size; x++) {
        if (result.data[y][x]) {
          parts.push(`M${x},${y}h1v1h-1z`);
        }
      }
    }
    return { modules: result.size, path: parts.join('') };
  }, [value]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${modules} ${modules}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${value}`}
      className={className}
    >
      <rect width={modules} height={modules} fill="#FFFFFF" />
      <path d={path} fill="#171614" />
    </svg>
  );
}

export function SidebarQrCard({ onExpand }: { onExpand: () => void }) {
  const url = getShareUrl();
  const displayHost = url.replace(/^https?:\/\//, '');

  return (
    <button
      type="button"
      onClick={onExpand}
      title="Show large stage QR code for meetup attendees"
      className="group flex items-center gap-2.5 w-full p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]"
    >
      <span className="shrink-0 overflow-hidden rounded-lg border border-black/5 bg-white p-1">
        <QrCodeSvg value={url} size={46} className="block" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--fg-primary)]">
          Scan to try live
          <Maximize2
            className="ml-auto h-3 w-3 text-[var(--fg-muted)] transition-transform duration-150 group-hover:scale-110 group-hover:text-[var(--fg-primary)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
        <span className="mt-0.5 block truncate font-mono text-[10px] text-[var(--fg-muted)]">{displayHost}</span>
      </span>
    </button>
  );
}

export function QrShareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pushToast } = useWorkStack();
  const [copied, setCopied] = useState(false);
  const url = getShareUrl();

  if (!open) return null;

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      pushToast('Live URL copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast('Clipboard blocked. Copy the URL below manually.', 'error');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-share-title"
        onClick={(e) => e.stopPropagation()}
        className="ws-enter w-full max-w-[440px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)]"
      >
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.85} aria-hidden="true" />
            <span className="text-[13px] font-semibold text-[var(--fg-primary)]">Live Demo QR</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR share dialog"
            className="grid h-7 w-7 place-items-center rounded-md text-[var(--fg-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </header>

        <div className="flex flex-col items-center px-6 py-6 text-center">
          <h2 id="qr-share-title" className="font-display text-[30px] leading-tight text-[var(--fg-primary)]">
            Try WorkStack on your phone
          </h2>
          <p className="mt-1 text-[13px] text-[var(--fg-secondary)]">
            Zero sign-up — every visitor gets an isolated workspace.
          </p>

          <div className="mt-5 rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
            <QrCodeSvg value={url} size={236} className="block" />
          </div>

          <div className="mt-5 flex w-full items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 pl-3">
            <code className="min-w-0 flex-1 truncate text-left font-mono text-[12px] text-[var(--fg-primary)]">{url}</code>
            <button
              type="button"
              onClick={() => void copyUrl()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--ink-btn)] px-3 text-[12px] font-medium text-[var(--ink-btn-fg)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)]"
            >
              {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label="Open live URL in new tab"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Clock, CornerDownLeft, Flag, Plus } from 'lucide-react';
import { DueBadge, PriorityBadge } from './Badges';
import { formatEstimate, parseQuickAdd } from '../lib/quickAdd';
import { useWorkStack } from '../store/WorkStackContext';
import type { TaskStatus } from '../types';

const CHIP =
  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] leading-none font-mono whitespace-nowrap border';

export function QuickAddBar({
  inputRef,
  defaultStatus,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  defaultStatus?: TaskStatus;
}) {
  const { state, quickAddTask, pushToast } = useWorkStack();
  const [value, setValue] = useState('');
  const parsed = useMemo(() => parseQuickAdd(value), [value]);
  const hasPriority = /(^|\s)!p[0-3](?=\s|$)/i.test(value);
  const objectiveKnown = state.objectives.some((o) => o.id === parsed.objectiveId);
  const hasTokens =
    hasPriority ||
    parsed.dueDate !== null ||
    parsed.estimateMin !== null ||
    parsed.tags.length > 0 ||
    parsed.objectiveId !== null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed.title) {
      if (value.trim()) pushToast('A task needs a title, not just tokens', 'error');
      return;
    }
    quickAddTask(value, defaultStatus);
    setValue('');
  }

  return (
    <form onSubmit={submit} className="group relative flex-1 min-w-0">
      <div className="flex items-center gap-2 h-9 pl-3 pr-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-within:border-[var(--accent)]">
        <Plus className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" strokeWidth={1.75} aria-hidden="true" />
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            if (value) setValue('');
            else e.currentTarget.blur();
          }}
          placeholder="Add task... e.g. Ship demo !P1 @today ~30m #meetup ^O-001"
          aria-label="Quick add task"
          spellCheck={false}
          className="flex-1 min-w-0 h-full bg-transparent text-[13px] text-[var(--fg-primary)] outline-none focus-visible:outline-none placeholder:font-mono placeholder:text-[12px] placeholder:text-[var(--fg-muted)]"
        />
        {hasTokens && (
          <div className="hidden sm:flex items-center gap-1 shrink-0" aria-label="Parsed tokens">
            {hasPriority && <PriorityBadge priority={parsed.priority} />}
            <DueBadge dueDate={parsed.dueDate} />
            {parsed.estimateMin !== null && (
              <span className={`${CHIP} border-[var(--border-subtle)] text-[var(--fg-secondary)] tabular-nums`}>
                <Clock className="w-3 h-3" strokeWidth={1.75} />
                {formatEstimate(parsed.estimateMin)}
              </span>
            )}
            {parsed.tags.map((tag) => (
              <span key={tag} className={`${CHIP} border-[var(--border-subtle)] text-[var(--fg-secondary)]`}>
                #{tag}
              </span>
            ))}
            {parsed.objectiveId && (
              <span
                title={objectiveKnown ? undefined : `No objective ${parsed.objectiveId} in this workspace`}
                className={`${CHIP} ${
                  objectiveKnown
                    ? 'border-[var(--border-subtle)] text-[var(--fg-secondary)]'
                    : 'border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger-soft)]'
                }`}
              >
                <Flag className="w-3 h-3" strokeWidth={1.75} />
                {parsed.objectiveId}
              </span>
            )}
          </div>
        )}
        {value ? (
          <button
            type="submit"
            disabled={!parsed.title}
            className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md text-[12px] font-medium bg-[var(--ink-btn)] text-[var(--ink-btn-fg)] transition-colors duration-150 hover:bg-[var(--ink-btn-hover)] active:translate-y-px disabled:opacity-40 disabled:pointer-events-none"
          >
            Add
            <CornerDownLeft className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
          </button>
        ) : (
          <kbd className="hidden sm:inline-flex items-center h-5 px-1.5 rounded border border-[var(--border-subtle)] text-[11px] text-[var(--fg-muted)] group-focus-within:invisible">
            A
          </kbd>
        )}
      </div>
    </form>
  );
}

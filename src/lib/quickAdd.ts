import type { DayCheckin, Objective, Priority, Task, WorklogEntry } from '../types';

export interface ParsedQuickAdd {
  title: string;
  priority: Priority;
  dueDate: string | null;
  estimateMin: number | null;
  tags: string[];
  objectiveId: string | null;
}

export function isoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(base: Date, days: number): string {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return isoDate(next);
}

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export function parseDueToken(raw: string, now: Date = new Date()): string | null {
  const token = raw.trim().toLowerCase();
  if (!token) return null;
  if (token === 'today' || token === 'tod') return isoDate(now);
  if (token === 'tomorrow' || token === 'tom') return addDays(now, 1);
  if (token === 'nextweek' || token === 'nw') return addDays(now, 7);

  if (token in WEEKDAYS) {
    const target = WEEKDAYS[token];
    const current = now.getDay();
    const diff = (target - current + 7) % 7 || 7;
    return addDays(now, diff);
  }

  const plusDays = /^(\d+)d$/.exec(token);
  if (plusDays) {
    return addDays(now, Number(plusDays[1]));
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(token)) {
    const parsed = new Date(`${token}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) return token;
  }

  return null;
}

export function parseEstimateToken(raw: string): number | null {
  const token = raw.trim().toLowerCase();
  const hours = /^(\d+(?:\.\d+)?)h$/.exec(token);
  if (hours) return Math.max(5, Math.round(Number(hours[1]) * 60));
  const mins = /^(\d+)m$/.exec(token);
  if (mins) return Math.max(5, Number(mins[1]));
  return null;
}

/**
 * Parses WorkStack Quick-Add DSL:
 *   "Ship Replit web demo !P1 @tomorrow ~45m #meetup #web ^O-001"
 */
export function parseQuickAdd(input: string, now: Date = new Date()): ParsedQuickAdd {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  const titleParts: string[] = [];
  let priority: Priority = 2;
  let dueDate: string | null = null;
  let estimateMin: number | null = null;
  const tags: string[] = [];
  let objectiveId: string | null = null;

  for (const tok of tokens) {
    const prio = /^!p([0-3])$/i.exec(tok);
    if (prio) {
      priority = Number(prio[1]) as Priority;
      continue;
    }

    if (tok.startsWith('@') && tok.length > 1) {
      const parsedDue = parseDueToken(tok.slice(1), now);
      if (parsedDue) {
        dueDate = parsedDue;
        continue;
      }
    }

    if (tok.startsWith('~') && tok.length > 1) {
      const parsedEst = parseEstimateToken(tok.slice(1));
      if (parsedEst !== null) {
        estimateMin = parsedEst;
        continue;
      }
    }

    if (tok.startsWith('#') && tok.length > 1) {
      const tag = tok.slice(1).toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (tag) {
        if (!tags.includes(tag)) tags.push(tag);
        continue;
      }
    }

    const obj = /^\^(O-\d{3,4})$/i.exec(tok);
    if (obj) {
      objectiveId = obj[1].toUpperCase();
      continue;
    }

    titleParts.push(tok);
  }

  return {
    title: titleParts.join(' ').trim(),
    priority,
    dueDate,
    estimateMin,
    tags,
    objectiveId,
  };
}

export interface FocusBuckets {
  topThree: Task[];
  overdue: Task[];
  dueToday: Task[];
  inProgress: Task[];
  upNext: Task[];
  completedToday: Task[];
}

export function scoreTaskForFocus(task: Task, today: string): number {
  let score = (3 - task.priority) * 40;
  if (task.pinnedFocus) score += 200;
  if (task.status === 'started') score += 35;
  if (task.dueDate) {
    if (task.dueDate < today) score += 110;
    else if (task.dueDate === today) score += 75;
  }
  if (task.blockedBy.length > 0) score -= 50;
  return score;
}

export function computeFocusBuckets(tasks: Task[], today: string = isoDate()): FocusBuckets {
  const open = tasks.filter((t) => t.status !== 'done');
  const sorted = [...open].sort((a, b) => {
    const diff = scoreTaskForFocus(b, today) - scoreTaskForFocus(a, today);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  const pinned = sorted.filter((t) => t.pinnedFocus);
  const topThree = [...pinned, ...sorted.filter((t) => !t.pinnedFocus)].slice(0, 3);
  const topIds = new Set(topThree.map((t) => t.id));

  const rest = sorted.filter((t) => !topIds.has(t.id));
  const overdue = rest.filter((t) => t.dueDate !== null && t.dueDate < today);
  const dueToday = rest.filter((t) => t.dueDate === today);
  const inProgress = rest.filter(
    (t) => t.status === 'started' && t.dueDate !== today && !(t.dueDate && t.dueDate < today),
  );
  const covered = new Set([...overdue, ...dueToday, ...inProgress].map((t) => t.id));
  const upNext = rest.filter((t) => !covered.has(t.id));
  const completedToday = tasks.filter(
    (t) => t.status === 'done' && (t.completedAt?.startsWith(today) ?? false),
  );

  return { topThree, overdue, dueToday, inProgress, upNext, completedToday };
}

export function objectiveProgress(objective: Objective): number {
  if (objective.keyResults.length === 0) return 0;
  const total = objective.keyResults.reduce((acc, kr) => acc + kr.progress, 0);
  return Math.round(total / objective.keyResults.length);
}

export function formatEstimate(minutes: number | null): string {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function renderTaskContextMarkdown(task: Task, objectives: Objective[]): string {
  const obj = objectives.find((o) => o.id === task.objectiveId);
  const lines = [
    `# ${task.id}: ${task.title}`,
    '',
    `- **Status**: \`${task.status}\``,
    `- **Priority**: \`P${task.priority}\``,
    task.dueDate ? `- **Due**: \`${task.dueDate}\`` : null,
    task.estimateMin ? `- **Estimate**: \`${formatEstimate(task.estimateMin)}\`` : null,
    task.tags.length > 0 ? `- **Tags**: ${task.tags.map((t) => `\`#${t}\``).join(' ')}` : null,
    obj ? `- **Objective**: ${obj.id} — ${obj.title} (${objectiveProgress(obj)}%)` : null,
    task.sourcePlugin
      ? `- **Source**: \`bitefoundry-${task.sourcePlugin}\` (${task.sourceRef ?? 'linked'})`
      : null,
    task.blockedBy.length > 0 ? `- **Blocked by**: ${task.blockedBy.join(', ')}` : null,
    '',
  ].filter((l): l is string => l !== null);

  if (task.subtasks.length > 0) {
    lines.push('## Subtasks');
    for (const s of task.subtasks) {
      lines.push(`- [${s.done ? 'x' : ' '}] ${s.title}`);
    }
    lines.push('');
  }

  if (task.detail.trim()) {
    lines.push(task.detail.trim());
  }

  return lines.join('\n');
}

export function renderDailyReportMarkdown(
  date: string,
  tasks: Task[],
  worklogs: WorklogEntry[],
  checkin: DayCheckin | undefined,
): string {
  const doneToday = tasks.filter((t) => t.status === 'done' && t.completedAt?.startsWith(date));
  const active = tasks.filter((t) => t.status === 'started');
  const logs = worklogs.filter((w) => w.date === date);

  const lines = [`# WorkStack Daily Review — ${date}`, ''];
  if (checkin) {
    lines.push(`- **Energy**: ${checkin.energy}/5`);
    if (checkin.topWin) lines.push(`- **Top Win**: ${checkin.topWin}`);
    if (checkin.blocker) lines.push(`- **Blocker**: ${checkin.blocker}`);
    if (checkin.planNote) lines.push(`- **Tomorrow Focus**: ${checkin.planNote}`);
    lines.push('');
  }

  lines.push(`## Completed (${doneToday.length})`);
  if (doneToday.length === 0) {
    lines.push('- _No tasks completed yet today._');
  } else {
    for (const t of doneToday) {
      lines.push(`- [x] **${t.id}** ${t.title} (\`P${t.priority}\`)`);
    }
  }
  lines.push('');

  lines.push(`## In Progress (${active.length})`);
  for (const t of active) {
    lines.push(`- [ ] **${t.id}** ${t.title} (\`P${t.priority}\`)`);
  }
  lines.push('');

  lines.push(`## Worklog (${logs.length})`);
  for (const w of logs) {
    const taskPart = w.taskId ? ` [${w.taskId}]` : '';
    const durPart = w.minutes ? ` (${formatEstimate(w.minutes)})` : '';
    lines.push(`- \`${w.time}\`${taskPart} ${w.text}${durPart}`);
  }

  return lines.join('\n');
}

export function renderWeeklyReportMarkdown(
  tasks: Task[],
  objectives: Objective[],
  worklogs: WorklogEntry[],
): string {
  const done = tasks.filter((t) => t.status === 'done');
  const open = tasks.filter((t) => t.status !== 'done');
  const loggedMin = worklogs.reduce((acc, w) => acc + (w.minutes ?? 0), 0);

  const lines = [
    `# WorkStack Weekly Execution Summary`,
    '',
    `- **Completed Tasks**: ${done.length}`,
    `- **Active / Queued Tasks**: ${open.length}`,
    `- **Logged Deep Work**: ${formatEstimate(loggedMin) || '0m'}`,
    '',
    '## Quarterly Objectives',
  ];

  for (const obj of objectives) {
    lines.push(`- **${obj.id}** ${obj.title} — **${objectiveProgress(obj)}%**`);
    for (const kr of obj.keyResults) {
      lines.push(`  - ${kr.title}: ${kr.progress}% (${kr.targetLabel})`);
    }
  }

  lines.push('', '## Highlights Shipped');
  for (const t of done) {
    lines.push(`- [x] **${t.id}** ${t.title}`);
  }

  return lines.join('\n');
}

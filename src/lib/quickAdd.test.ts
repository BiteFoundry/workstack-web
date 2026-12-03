import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDemoState } from '../data/demoSeed';
import type { Objective, Task } from '../types';
import {
  computeFocusBuckets,
  objectiveProgress,
  parseQuickAdd,
  renderDailyReportMarkdown,
  renderTaskContextMarkdown,
  renderWeeklyReportMarkdown,
} from './quickAdd';

// Thursday 2026-12-03, local time (isoDate uses local calendar fields).
const NOW = new Date(2026, 11, 3, 10, 0, 0);
const TODAY = '2026-12-03';

function task(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    title: `Task ${id}`,
    status: 'ready',
    priority: 2,
    dueDate: null,
    estimateMin: null,
    tags: [],
    objectiveId: null,
    sourcePlugin: null,
    sourceRef: null,
    sourceUrl: null,
    blockedBy: [],
    detail: '',
    subtasks: [],
    pinnedFocus: false,
    createdAt: '',
    updatedAt: '',
    completedAt: null,
    ...patch,
  };
}

const objective = (progress: number[]): Objective => ({
  id: 'O-900',
  quarter: '2026-Q4',
  title: 'Test objective',
  keyResults: progress.map((p, i) => ({ id: `KR-${i}`, title: `KR ${i}`, targetLabel: '100%', progress: p })),
});

describe('parseQuickAdd', () => {
  it('parses the full DSL and keeps the rest as title', () => {
    assert.deepEqual(parseQuickAdd('Ship Replit web demo !P1 @tomorrow ~45m #meetup #web ^O-001', NOW), {
      title: 'Ship Replit web demo',
      priority: 1,
      dueDate: '2026-12-04',
      estimateMin: 45,
      tags: ['meetup', 'web'],
      objectiveId: 'O-001',
    });
  });

  it('defaults to P2 with no metadata', () => {
    assert.deepEqual(parseQuickAdd('  Plain   task  ', NOW), {
      title: 'Plain task',
      priority: 2,
      dueDate: null,
      estimateMin: null,
      tags: [],
      objectiveId: null,
    });
  });

  for (const p of [0, 1, 2, 3]) {
    it(`reads !P${p} (case-insensitive)`, () => {
      assert.equal(parseQuickAdd(`Fix !P${p}`, NOW).priority, p);
      assert.equal(parseQuickAdd(`Fix !p${p}`, NOW).priority, p);
    });
  }

  for (const [token, due] of [
    ['@today', '2026-12-03'],
    ['@tomorrow', '2026-12-04'],
    ['@2026-12-20', '2026-12-20'],
    ['@3d', '2026-12-06'],
    ['@30d', '2027-01-02'],
    ['@fri', '2026-12-04'],
    ['@thu', '2026-12-10'],
  ] as const) {
    it(`resolves ${token} to ${due}`, () => {
      const parsed = parseQuickAdd(`Call ${token}`, NOW);
      assert.equal(parsed.dueDate, due);
      assert.equal(parsed.title, 'Call');
    });
  }

  for (const [token, minutes] of [
    ['~45m', 45],
    ['~1.5h', 90],
    ['~2h', 120],
    ['~1m', 5],
  ] as const) {
    it(`parses estimate ${token} as ${minutes} minutes`, () => {
      assert.equal(parseQuickAdd(`Write ${token}`, NOW).estimateMin, minutes);
    });
  }

  it('lowercases, sanitizes and dedupes tags', () => {
    assert.deepEqual(parseQuickAdd('Demo #Meetup #web! #meetup', NOW).tags, ['meetup', 'web']);
  });

  it('normalizes the objective link', () => {
    assert.equal(parseQuickAdd('Plan ^o-001', NOW).objectiveId, 'O-001');
  });

  it('leaves invalid tokens in the title', () => {
    const input = 'Fix !P9 @someday @2026-13-45 ~soon #!!! ^O-1 @ ~ #';
    assert.deepEqual(parseQuickAdd(input, NOW), {
      title: input,
      priority: 2,
      dueDate: null,
      estimateMin: null,
      tags: [],
      objectiveId: null,
    });
  });
});

describe('computeFocusBuckets', () => {
  it('always puts pinned tasks in topThree, even against urgent ones', () => {
    const tasks = [
      task('T-1', { priority: 0, dueDate: '2026-12-01' }),
      task('T-2', { priority: 0, dueDate: '2026-12-01' }),
      task('T-3', { priority: 0, dueDate: '2026-12-01' }),
      task('T-9', { priority: 3, pinnedFocus: true, dueDate: '2026-12-31' }),
    ];
    const buckets = computeFocusBuckets(tasks, TODAY);
    assert.deepEqual(buckets.topThree.map((t) => t.id), ['T-9', 'T-1', 'T-2']);
    assert.deepEqual(buckets.overdue.map((t) => t.id), ['T-3']);
  });

  it('ranks overdue above future work and sorts the rest into buckets', () => {
    const pinned = ['P-1', 'P-2', 'P-3'].map((id) => task(id, { pinnedFocus: true }));
    const tasks = [
      ...pinned,
      task('T-future', { priority: 1, dueDate: '2026-12-10' }),
      task('T-overdue', { priority: 2, dueDate: '2026-12-01' }),
      task('T-today', { dueDate: TODAY }),
      task('T-started', { status: 'started' }),
    ];
    assert.equal(computeFocusBuckets(tasks.slice(3), TODAY).topThree[0].id, 'T-overdue');

    const buckets = computeFocusBuckets(tasks, TODAY);
    assert.deepEqual(buckets.topThree.map((t) => t.id), ['P-1', 'P-2', 'P-3']);
    assert.deepEqual(buckets.overdue.map((t) => t.id), ['T-overdue']);
    assert.deepEqual(buckets.dueToday.map((t) => t.id), ['T-today']);
    assert.deepEqual(buckets.inProgress.map((t) => t.id), ['T-started']);
    assert.deepEqual(buckets.upNext.map((t) => t.id), ['T-future']);
  });

  it('moves tasks completed today to completedToday only', () => {
    const tasks = [
      task('T-done', { status: 'done', pinnedFocus: true, dueDate: TODAY, completedAt: `${TODAY}T07:00:00Z` }),
      task('T-old', { status: 'done', completedAt: '2026-12-02T07:00:00Z' }),
      task('T-open'),
    ];
    const { completedToday, ...open } = computeFocusBuckets(tasks, TODAY);
    assert.deepEqual(completedToday.map((t) => t.id), ['T-done']);
    const openIds = Object.values(open).flat().map((t) => t.id);
    assert.deepEqual(openIds, ['T-open']);
  });
});

describe('objectiveProgress', () => {
  it('averages key results and rounds', () => {
    assert.equal(objectiveProgress(objective([92, 80, 75])), 82);
    assert.equal(objectiveProgress(objective([50, 51])), 51);
    assert.equal(objectiveProgress(objective([33, 33, 34])), 33);
  });

  it('returns 0 without key results', () => {
    assert.equal(objectiveProgress(objective([])), 0);
  });
});

describe('markdown renderers', () => {
  const state = createDemoState(NOW);

  it('renders task context with metadata, objective and subtasks', () => {
    const md = renderTaskContextMarkdown(state.tasks.find((t) => t.id === 'T-0001')!, state.objectives);
    assert.match(md, /^# T-0001: Finalize live Replit deployment/);
    for (const line of [
      '- **Status**: `started`',
      '- **Priority**: `P0`',
      '- **Due**: `2026-12-03`',
      '- **Estimate**: `45m`',
      '`#meetup` `#replit` `#demo`',
      '- **Objective**: O-001 — Ship BiteFoundry WorkStack Multiplexer v0.1 (82%)',
      '- **Source**: `bitefoundry-teams` (#replit-meetup)',
      '## Subtasks',
      '- [x] Check mobile viewport',
      '- [ ] Rehearse',
    ]) {
      assert.ok(md.includes(line), `missing line: ${line}`);
    }
  });

  it('omits empty optional fields from task context', () => {
    assert.equal(renderTaskContextMarkdown(task('T-7'), []), '# T-7: Task T-7\n\n- **Status**: `ready`\n- **Priority**: `P2`\n');
  });

  it('renders the daily report', () => {
    const md = renderDailyReportMarkdown(TODAY, state.tasks, state.worklogs, state.checkins[TODAY]);
    for (const line of [
      '# WorkStack Daily Review — 2026-12-03',
      '- **Energy**: 4/5',
      '## Completed (2)',
      '- [x] **T-0009**',
      '- [x] **T-0010**',
      '## In Progress (2)',
      '- [ ] **T-0001**',
      '- [ ] **T-0003**',
      '## Worklog (3)',
      '- `16:58` [T-0009] Released bitefoundry-obsidian v0.6.11',
      '(1h 30m)',
    ]) {
      assert.ok(md.includes(line), `missing line: ${line}`);
    }
    assert.ok(renderDailyReportMarkdown(TODAY, [], [], undefined).includes('- _No tasks completed yet today._'));
  });

  it('renders the weekly report', () => {
    const md = renderWeeklyReportMarkdown(state.tasks, state.objectives, state.worklogs);
    for (const line of [
      '- **Completed Tasks**: 2',
      '- **Active / Queued Tasks**: 9',
      '- **Logged Deep Work**: 4h 30m',
      '- **O-001** Ship BiteFoundry WorkStack Multiplexer v0.1 — **82%**',
      '- **O-002** Zero-Loss Concurrent Agent Tooling — **94%**',
      '- **O-003** Sustainable Deep-Work Operating Rhythm — **64%**',
      '## Highlights Shipped',
      '- [x] **T-0009**',
    ]) {
      assert.ok(md.includes(line), `missing line: ${line}`);
    }
    assert.ok(renderWeeklyReportMarkdown([], [], []).includes('- **Logged Deep Work**: 0m'));
  });
});

describe('createDemoState', () => {
  const state = createDemoState(NOW);

  it('seeds the meetup demo workspace', () => {
    assert.equal(state.plugins.length, 9);
    assert.equal(new Set(state.plugins.map((p) => p.id)).size, 9);
    assert.equal(state.objectives.length, 3);
    assert.equal(state.tasks.length, 11);
    assert.equal(state.inbox.filter((i) => i.status === 'unread').length, 7);
  });

  it('has a valid initial selection and consistent references', () => {
    const taskIds = new Set(state.tasks.map((t) => t.id));
    const objectiveIds = new Set(state.objectives.map((o) => o.id));
    assert.equal(state.activeView, 'focus');
    if (state.selectedTaskId) assert.equal(taskIds.has(state.selectedTaskId), true);
    assert.equal(taskIds.size, state.tasks.length);
    for (const t of state.tasks) {
      if (t.objectiveId) assert.equal(objectiveIds.has(t.objectiveId), true);
      for (const dep of t.blockedBy) assert.equal(taskIds.has(dep), true);
    }
  });
});

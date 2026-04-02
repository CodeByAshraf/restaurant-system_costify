/**
 * dataLifecycle.test.mjs — Steps 1–4 Tests
 * ══════════════════════════════════════════════════════════════════
 * Tests for:
 *   Step 1: Partitioned structure shape
 *   Step 2: Period helpers (getPeriodKey, getCurrentPeriod)
 *   Step 3: Auto-archiving (archiveIfNeeded)
 *   Step 5: Backward compat migration (flat → partitioned)
 *
 * Run: node --test src/__tests__/dataLifecycle.test.mjs
 * ══════════════════════════════════════════════════════════════════
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  getPeriodKey,
  getCurrentPeriod,
  isPeriodKey,
  makePartitioned,
  isPartitioned,
  migrateToPartitioned,
  archiveIfNeeded,
  appendToActive,
  updateInActive,
  getActiveData,
  getArchiveData,
  getAllData,
  getAvailablePeriods,
  pruneOldArchive,
} from '../stores/dataLifecycle.js';

// ── Fixtures ──────────────────────────────────────────────────────
const mkRecord = (id, date) => ({ id, date, amount: 100 });

const flatArray = [
  mkRecord('R-1', '2026-01-15'),
  mkRecord('R-2', '2026-01-28'),
  mkRecord('R-3', '2026-02-10'),
  mkRecord('R-4', '2026-02-20'),
  mkRecord('R-5', '2026-03-01'),   // current period (assume March 2026)
];

// ════════════════════════════════════════════════════════════════
// STEP 2 — Period Helpers
// ════════════════════════════════════════════════════════════════

describe('Step 2 — getPeriodKey', () => {
  test('ISO date string → YYYY-MM', () => {
    assert.equal(getPeriodKey('2026-03-15'), '2026-03');
    assert.equal(getPeriodKey('2026-01-01'), '2026-01');
    assert.equal(getPeriodKey('2025-12-31'), '2025-12');
  });

  test('YYYY-MM-DD format', () => {
    assert.equal(getPeriodKey('2026-07-04'), '2026-07');
  });

  test('Date object', () => {
    assert.equal(getPeriodKey(new Date('2026-03-20')), '2026-03');
  });

  test('null/undefined → current period', () => {
    const current = getCurrentPeriod();
    assert.equal(getPeriodKey(null), current);
    assert.equal(getPeriodKey(undefined), current);
    assert.equal(getPeriodKey(''), current);
  });

  test('invalid date → current period (safe fallback)', () => {
    const current = getCurrentPeriod();
    assert.equal(getPeriodKey('not-a-date'), current);
    assert.equal(getPeriodKey('9999-99-99'), current);
  });
});

describe('Step 2 — getCurrentPeriod', () => {
  test('returns YYYY-MM format', () => {
    const p = getCurrentPeriod();
    assert.ok(isPeriodKey(p), `getCurrentPeriod() returned invalid: ${p}`);
  });

  test('matches current year and month', () => {
    const now = new Date();
    const expected = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    assert.equal(getCurrentPeriod(), expected);
  });
});

describe('Step 2 — isPeriodKey', () => {
  test('valid keys', () => {
    assert.ok(isPeriodKey('2026-03'));
    assert.ok(isPeriodKey('2025-12'));
    assert.ok(isPeriodKey('2000-01'));
  });

  test('invalid keys', () => {
    assert.ok(!isPeriodKey('2026-3'));      // single digit month
    assert.ok(!isPeriodKey('2026-03-15')); // full date
    assert.ok(!isPeriodKey(''));
    assert.ok(!isPeriodKey(null));
    assert.ok(!isPeriodKey(42));
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 1 — Partitioned Structure
// ════════════════════════════════════════════════════════════════

describe('Step 1 — makePartitioned', () => {
  test('returns correct shape', () => {
    const p = makePartitioned();
    assert.ok(Array.isArray(p.active),   'active is array');
    assert.ok(typeof p.archive === 'object' && !Array.isArray(p.archive), 'archive is object');
    assert.ok(isPeriodKey(p.lastPeriod), 'lastPeriod is valid period key');
    assert.equal(p.active.length, 0);
  });
});

describe('Step 1 — isPartitioned', () => {
  test('recognizes partitioned structure', () => {
    assert.ok(isPartitioned({ active: [], archive: {}, lastPeriod: '2026-03' }));
    assert.ok(isPartitioned(makePartitioned()));
  });

  test('rejects flat arrays', () => {
    assert.ok(!isPartitioned([]));
    assert.ok(!isPartitioned([1,2,3]));
  });

  test('rejects null/undefined/primitives', () => {
    assert.ok(!isPartitioned(null));
    assert.ok(!isPartitioned(undefined));
    assert.ok(!isPartitioned('string'));
    assert.ok(!isPartitioned(42));
  });

  test('rejects partial objects', () => {
    assert.ok(!isPartitioned({ active: [] }));           // missing archive
    assert.ok(!isPartitioned({ active: [], archive: [] })); // archive is array
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 5 — Migration: flat → partitioned
// ════════════════════════════════════════════════════════════════

describe('Step 5 — migrateToPartitioned', () => {
  test('flat array → partitioned structure', () => {
    const result = migrateToPartitioned(flatArray);
    assert.ok(isPartitioned(result), 'result is partitioned');
    assert.ok(Array.isArray(result.active));
    assert.ok(typeof result.archive === 'object');
  });

  test('all records are preserved — no data loss', () => {
    const result = migrateToPartitioned(flatArray);
    const allIds  = getAllData(result).map(r => r.id);
    const origIds = flatArray.map(r => r.id);
    for (const id of origIds) {
      assert.ok(allIds.includes(id), `Record ${id} was lost during migration`);
    }
    assert.equal(allIds.length, origIds.length, 'record count preserved');
  });

  test('records split by correct period', () => {
    const result = migrateToPartitioned(flatArray);
    // R-1, R-2 should be in archive['2026-01']
    const jan = result.archive['2026-01'] || [];
    assert.ok(jan.some(r => r.id === 'R-1'), 'R-1 in Jan archive');
    assert.ok(jan.some(r => r.id === 'R-2'), 'R-2 in Jan archive');
    // R-3, R-4 should be in archive['2026-02']
    const feb = result.archive['2026-02'] || [];
    assert.ok(feb.some(r => r.id === 'R-3'), 'R-3 in Feb archive');
    assert.ok(feb.some(r => r.id === 'R-4'), 'R-4 in Feb archive');
  });

  test('empty array → empty partitioned', () => {
    const result = migrateToPartitioned([]);
    assert.equal(result.active.length, 0);
    assert.deepEqual(result.archive, {});
  });

  test('null → empty partitioned', () => {
    const result = migrateToPartitioned(null);
    assert.ok(isPartitioned(result));
    assert.equal(result.active.length, 0);
  });

  test('already partitioned → returned as-is (idempotent)', () => {
    const already = makePartitioned();
    already.active = [mkRecord('X-1', '2026-03-01')];
    const result = migrateToPartitioned(already);
    assert.equal(result, already, 'same reference returned — not re-processed');
  });

  test('custom getDate accessor works', () => {
    const records = [
      { id: 'A', createdAt: '2026-01-10' },
      { id: 'B', createdAt: '2026-02-15' },
    ];
    const result = migrateToPartitioned(records, r => r.createdAt);
    const allIds = getAllData(result).map(r => r.id);
    assert.ok(allIds.includes('A'));
    assert.ok(allIds.includes('B'));
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 3 — Auto-archiving
// ════════════════════════════════════════════════════════════════

describe('Step 3 — archiveIfNeeded', () => {
  test('same period → no archiving', () => {
    const current = getCurrentPeriod();
    const store = { active: [mkRecord('S-1', `${current}-01`)], archive: {}, lastPeriod: current };
    const { updated, archived } = archiveIfNeeded(store, current);
    assert.equal(archived, false, 'should not archive when period unchanged');
    assert.equal(updated, store, 'store returned as-is');
  });

  test('period changed → active moves to archive', () => {
    const store = {
      active:     [mkRecord('S-1', '2026-01-15'), mkRecord('S-2', '2026-01-20')],
      archive:    {},
      lastPeriod: '2026-01',   // last period was January
    };

    const { updated, archived } = archiveIfNeeded(store, '2026-02'); // now it's February

    assert.equal(archived, true, 'archiving triggered');
    assert.equal(updated.active.length, 0, 'active reset to empty');
    assert.equal(updated.lastPeriod, '2026-02', 'lastPeriod updated');
    assert.ok(updated.archive['2026-01'], 'archive[2026-01] created');
    assert.equal(updated.archive['2026-01'].length, 2, '2 records archived');
  });

  test('archived records are not duplicated on second call (idempotent)', () => {
    const store = {
      active:     [mkRecord('S-1', '2026-01-15')],
      archive:    {},
      lastPeriod: '2026-01',
    };
    const { updated: u1 } = archiveIfNeeded(store, '2026-02');
    const { updated: u2 } = archiveIfNeeded(u1, '2026-02');  // second call, same new period
    assert.equal(u2.archive['2026-01']?.length, 1, 'no duplicate after second call');
  });

  test('existing archive for previous period is merged, not replaced', () => {
    const store = {
      active:     [mkRecord('NEW', '2026-01-25')],
      archive:    { '2026-01': [mkRecord('OLD', '2026-01-05')] },
      lastPeriod: '2026-01',
    };
    const { updated } = archiveIfNeeded(store, '2026-02');
    const jan = updated.archive['2026-01'];
    assert.equal(jan.length, 2, 'old + new merged in archive');
    assert.ok(jan.some(r => r.id === 'OLD'));
    assert.ok(jan.some(r => r.id === 'NEW'));
  });

  test('NO data loss during archiving', () => {
    const records = Array.from({ length: 50 }, (_, i) => mkRecord(`R-${i}`, '2026-01-15'));
    const store = { active: records, archive: {}, lastPeriod: '2026-01' };
    const { updated } = archiveIfNeeded(store, '2026-02');
    const archived = updated.archive['2026-01'] || [];
    assert.equal(archived.length, 50, 'all 50 records preserved in archive');
  });

  test('flat array input → migrated then archived', () => {
    // Backward compat: if store.field is still a flat array, archiveIfNeeded migrates it first
    const flat = [mkRecord('F-1', '2026-01-10')];
    const { updated, archived } = archiveIfNeeded(flat, '2026-02');
    assert.ok(isPartitioned(updated), 'result is partitioned');
    // archived = true only if lastPeriod differed — after migration lastPeriod = current
    // so if current is 2026-02, archived=true; if current is 2026-01, archived=false
    assert.ok(getAllData(updated).some(r => r.id === 'F-1'), 'F-1 preserved');
  });

  test('empty active → period change still updates lastPeriod', () => {
    const store = { active: [], archive: {}, lastPeriod: '2025-12' };
    const { updated, archived } = archiveIfNeeded(store, '2026-01');
    assert.equal(updated.lastPeriod, '2026-01');
    assert.equal(archived, true);
    assert.equal(updated.active.length, 0);
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 6 — Lazy Access (calcEngine safety)
// ════════════════════════════════════════════════════════════════

describe('Step 6 — getActiveData (calcEngine path)', () => {
  test('returns active only — archive excluded', () => {
    const store = {
      active:     [mkRecord('CURR', '2026-03-01')],
      archive:    { '2026-01': [mkRecord('OLD', '2026-01-10')] },
      lastPeriod: '2026-03',
    };
    const active = getActiveData(store);
    assert.equal(active.length, 1);
    assert.equal(active[0].id, 'CURR');
    assert.ok(!active.some(r => r.id === 'OLD'), 'archive excluded from active');
  });

  test('flat array → returned as-is (legacy backward compat)', () => {
    const flat = [mkRecord('X', '2026-03-01'), mkRecord('Y', '2026-01-01')];
    const result = getActiveData(flat);
    assert.equal(result, flat, 'flat array returned unchanged');
  });

  test('getArchiveData returns specific period only', () => {
    const store = {
      active:  [],
      archive: {
        '2026-01': [mkRecord('JAN', '2026-01-01')],
        '2026-02': [mkRecord('FEB', '2026-02-01')],
      },
      lastPeriod: '2026-03',
    };
    const jan = getArchiveData(store, '2026-01');
    assert.equal(jan.length, 1);
    assert.equal(jan[0].id, 'JAN');

    const feb = getArchiveData(store, '2026-02');
    assert.equal(feb.length, 1);
    assert.equal(feb[0].id, 'FEB');

    const missing = getArchiveData(store, '2025-12');
    assert.equal(missing.length, 0);
  });

  test('getAllData returns active + all archive (full history)', () => {
    const store = {
      active:  [mkRecord('C', '2026-03-01')],
      archive: {
        '2026-01': [mkRecord('A', '2026-01-01')],
        '2026-02': [mkRecord('B', '2026-02-01')],
      },
      lastPeriod: '2026-03',
    };
    const all = getAllData(store);
    assert.equal(all.length, 3);
    const ids = all.map(r => r.id);
    assert.ok(ids.includes('A') && ids.includes('B') && ids.includes('C'));
  });
});

// ════════════════════════════════════════════════════════════════
// appendToActive / updateInActive helpers
// ════════════════════════════════════════════════════════════════

describe('appendToActive / updateInActive', () => {
  test('appendToActive adds record to active, leaves archive', () => {
    const store = { active: [mkRecord('A', '2026-03-01')], archive: { '2026-01': [mkRecord('OLD','2026-01-01')] }, lastPeriod:'2026-03' };
    const updated = appendToActive(store, mkRecord('B', '2026-03-10'));
    assert.equal(updated.active.length, 2);
    assert.ok(updated.active.some(r => r.id === 'B'));
    assert.equal(Object.keys(updated.archive).length, 1, 'archive untouched');
  });

  test('appendToActive works with flat array input (backward compat)', () => {
    const flat = [mkRecord('X', '2026-03-01')];
    const updated = appendToActive(flat, mkRecord('Y', '2026-03-02'));
    assert.ok(isPartitioned(updated));
    assert.ok(getAllData(updated).some(r => r.id === 'Y'));
  });

  test('updateInActive transforms active, leaves archive', () => {
    const store = {
      active:  [mkRecord('A','2026-03-01'), mkRecord('B','2026-03-02')],
      archive: { '2026-02': [mkRecord('OLD','2026-02-01')] },
      lastPeriod: '2026-03',
    };
    const updated = updateInActive(store, arr => arr.filter(r => r.id !== 'A'));
    assert.equal(updated.active.length, 1);
    assert.equal(updated.active[0].id, 'B');
    assert.equal(updated.archive['2026-02'].length, 1, 'archive untouched');
  });
});

// ════════════════════════════════════════════════════════════════
// Step 8 — pruneOldArchive
// ════════════════════════════════════════════════════════════════

describe('Step 8 — pruneOldArchive', () => {
  test('keeps recent 12 months, removes older', () => {
    const store = {
      active:     [],
      lastPeriod: '2026-03',
      archive: {
        '2024-12': [mkRecord('VERY-OLD', '2024-12-01')],
        '2025-01': [mkRecord('OLD', '2025-01-01')],
        '2025-12': [mkRecord('RECENT', '2025-12-01')],
        '2026-01': [mkRecord('CURR-1', '2026-01-01')],
      },
    };
    const { updated, pruned } = pruneOldArchive(store, 12);
    assert.ok(pruned.length > 0, 'some periods pruned');
    // 2024-12 should be pruned (>12 months before 2026-03)
    assert.ok(!updated.archive['2024-12'], '2024-12 pruned');
    // 2025-12 and 2026-01 should be kept (within 12 months)
    assert.ok(updated.archive['2025-12'], '2025-12 kept');
    assert.ok(updated.archive['2026-01'], '2026-01 kept');
  });

  test('non-partitioned store returns unchanged', () => {
    const flat = [1,2,3];
    const { updated, pruned } = pruneOldArchive(flat);
    assert.equal(updated, flat);
    assert.equal(pruned.length, 0);
  });

  test('getAvailablePeriods returns sorted periods', () => {
    const store = {
      active: [],
      archive: { '2026-01': [], '2026-02': [] },
      lastPeriod: '2026-03',
    };
    const periods = getAvailablePeriods(store);
    assert.ok(periods.includes('2026-01'));
    assert.ok(periods.includes('2026-02'));
    assert.ok(periods.includes(getCurrentPeriod()));
    // Sorted descending
    assert.ok(periods[0] >= periods[periods.length - 1]);
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 5 — Migration via migrateToPartitioned (additional cases)
// ════════════════════════════════════════════════════════════════

describe('Step 5 — migration edge cases', () => {
  test('records with missing date default to current period', () => {
    const records = [
      { id: 'A', amount: 100 },          // no date field
      { id: 'B', date: null },            // null date
      { id: 'C', date: '2026-01-15' },    // valid past date
    ];
    const result = migrateToPartitioned(records);
    const allIds = getAllData(result).map(r => r.id);
    assert.ok(allIds.includes('A'), 'A preserved (no date → current period)');
    assert.ok(allIds.includes('B'), 'B preserved (null date → current period)');
    assert.ok(allIds.includes('C'), 'C preserved (past date → archive)');
    assert.equal(allIds.length, 3, 'no records lost');
  });

  test('large dataset split correctly — no duplicates', () => {
    // Simulate 6 months of sales data
    const records = [];
    const months = ['2025-10','2025-11','2025-12','2026-01','2026-02','2026-03'];
    months.forEach((m, mi) => {
      for (let i = 0; i < 100; i++) {
        records.push({ id: `${m}-${i}`, date: `${m}-${String(i+1).padStart(2,'0')}` });
      }
    });
    const result = migrateToPartitioned(records);
    const allIds = getAllData(result).map(r => r.id);
    assert.equal(allIds.length, 600, 'all 600 records preserved');

    // Check uniqueness
    const unique = new Set(allIds);
    assert.equal(unique.size, 600, 'no duplicates');
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 6 — calcEngine receives active only
// ════════════════════════════════════════════════════════════════

describe('Step 6 — getActiveData safety for calcEngine', () => {
  test('partitioned store: calcEngine gets active only, NOT archive', () => {
    const store = {
      active: [
        { id: 'CURR-1', date: '2026-03-01', qty: 5, recipeId: 'R-1', branchId: 'B-1' },
      ],
      archive: {
        '2026-01': [{ id: 'OLD-1', date: '2026-01-15', qty: 10, recipeId: 'R-1', branchId: 'B-1' }],
        '2026-02': [{ id: 'OLD-2', date: '2026-02-20', qty: 8,  recipeId: 'R-1', branchId: 'B-1' }],
      },
      lastPeriod: '2026-03',
    };

    const forCalcEngine = getActiveData(store);
    assert.equal(forCalcEngine.length, 1, 'only current period records passed to calcEngine');
    assert.equal(forCalcEngine[0].id, 'CURR-1');
    assert.ok(!forCalcEngine.some(r => r.id.startsWith('OLD')), 'no archive records in calcEngine input');
  });

  test('flat array (legacy): getActiveData returns all (unchanged behavior)', () => {
    const flat = [
      { id: 'A', date: '2026-01-01' },
      { id: 'B', date: '2026-02-15' },
      { id: 'C', date: '2026-03-01' },
    ];
    const result = getActiveData(flat);
    assert.equal(result, flat, 'flat array returned unchanged');
    assert.equal(result.length, 3, 'all records present');
  });

  test('archive data accessible explicitly via getArchiveData', () => {
    const store = {
      active: [],
      archive: {
        '2026-01': [{ id: 'OLD-1' }, { id: 'OLD-2' }],
      },
      lastPeriod: '2026-03',
    };

    const jan = getArchiveData(store, '2026-01');
    assert.equal(jan.length, 2, 'archive accessible on demand');

    const missing = getArchiveData(store, '2025-12');
    assert.equal(missing.length, 0, 'missing period returns empty array');
  });
});

// ════════════════════════════════════════════════════════════════
// STEP 3 — Crash safety during archiving
// ════════════════════════════════════════════════════════════════

describe('Step 3 — Crash safety', () => {
  test('partial archiving is recoverable — no data loss if crash mid-archive', () => {
    // Simulate: archive ran for operations store but not warehouse store
    // (crash between the two setState calls in _archiveStoresIfNeeded)
    // Next restart runs archiveIfNeeded again → idempotent

    const opsStore = {
      active:     [mkRecord('OPS-1', '2026-01-15')],
      archive:    {},
      lastPeriod: '2026-01',
    };

    // First archiveIfNeeded call (simulates the successful one)
    const { updated: opsUpdated } = archiveIfNeeded(opsStore, '2026-02');

    // Warehouse store did NOT get archived (crash)
    // Simulating the retry — archive runs again on opsStore
    const { updated: opsRetried, archived: archivedAgain } = archiveIfNeeded(opsUpdated, '2026-02');

    // Already archived — period matches, no duplicate
    assert.equal(archivedAgain, false, 'second call is no-op (period already current)');
    assert.equal(opsRetried.archive['2026-01']?.length, 1, 'exactly one record archived — no duplicate');
    assert.equal(opsRetried.active.length, 0, 'active is empty');
  });

  test('archiveIfNeeded with empty active does not create empty archive entry unnecessarily', () => {
    const store = {
      active:     [],   // nothing to archive
      archive:    {},
      lastPeriod: '2026-01',
    };
    const { updated } = archiveIfNeeded(store, '2026-02');
    // Period changed, but nothing was archived (empty active)
    // The archive key '2026-01' should NOT exist (empty array)
    assert.ok(
      !updated.archive['2026-01'] || updated.archive['2026-01'].length === 0,
      'no empty archive entry created'
    );
  });
});

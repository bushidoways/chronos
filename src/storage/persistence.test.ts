import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBlankWorkspacePreset, createCareerTransitionPreset } from '../data/presets';
import { useChronosStore } from '../store/useChronosStore';
import { MAX_EVENTS_PER_SCENARIO, type ChronosWorkspace } from '../types/chronos';
import {
  loadAllWorkspacesLocal,
  MAX_IMPORT_BYTES,
  parseWorkspaceFromJson,
  saveWorkspaceLocal,
} from './db';

const store = () => useChronosStore.getState();

/** Writes past the app's own validation, like the versions that saved invalid workspaces did. */
async function putRaw(payload: { id: string; updatedAt: string }) {
  const raw = new Dexie('chronos_genesis_db');
  await raw.open();
  await raw.table('workspaces').put({ id: payload.id, updatedAt: payload.updatedAt, payload });
  raw.close();
}

async function clearRows() {
  await loadAllWorkspacesLocal(); // creates the schema on first use
  const raw = new Dexie('chronos_genesis_db');
  await raw.open();
  await Promise.all(raw.tables.map((t) => t.clear()));
  raw.close();
}

function broken(base: ChronosWorkspace): ChronosWorkspace {
  return {
    ...base,
    title: 'Rencana asli',
    scenarios: base.scenarios.map((s, i) => (i === 0 ? { ...s, name: '' } : s)),
  };
}

describe('workspace changes never save something that cannot be loaded again', () => {
  beforeEach(async () => {
    await clearRows();
    store().createNewBlankWorkspace();
    useChronosStore.setState({ toast: null });
  });

  it.each([
    ['an empty path name', () => store().updateScenarioMeta('tl-a-base', { name: '' })],
    ['an 81-character path name', () => store().updateScenarioMeta('tl-a-base', { name: 'x'.repeat(81) })],
    ['a 37-month gap', () => store().updateScenarioStrategy('tl-a-base', { gapMonths: 37 })],
    ['an income above the cap', () => store().updateSnapshot({ baseMonthlyIncome: 1e12 + 1 })],
  ])('refuses %s and says so', (_label, change) => {
    const before = store().workspace;
    change();
    expect(store().workspace).toBe(before);
    expect(store().toast?.tone).toBe('warn');
  });

  it('still accepts a valid change', () => {
    store().updateScenarioMeta('tl-a-base', { name: 'Nama baru' });
    expect(store().workspace.scenarios[0].name).toBe('Nama baru');
  });
});

describe('stored workspaces that fail validation', () => {
  beforeEach(clearRows);

  it('survive startup even when the bundled example reuses their id', async () => {
    const mine = broken(createCareerTransitionPreset());
    await putRaw(mine);

    await store().initialize();
    store().loadCareerPreset();
    await saveWorkspaceLocal(store().workspace);

    expect(store().unreadableWorkspaces.map((w) => w.payload)).toEqual([mine]);
    const again = await loadAllWorkspacesLocal();
    expect(again.unreadable.map((w) => w.payload)).toEqual([mine]);
    expect(again.workspaces.map((w) => w.id)).toEqual(['preset-career-transition']);
  });

  it('do not hide the healthy ones, and go away only when discarded', async () => {
    const healthy = { ...createBlankWorkspacePreset(), id: 'ws-sehat' };
    await saveWorkspaceLocal(healthy);
    await putRaw({ ...broken(createBlankWorkspacePreset()), id: 'ws-rusak' });

    await store().initialize();
    expect(store().workspace.id).toBe('ws-sehat');
    expect(store().unreadableWorkspaces).toHaveLength(1);

    store().discardUnreadableWorkspace(store().unreadableWorkspaces[0].id);
    expect(store().unreadableWorkspaces).toEqual([]);
    expect((await loadAllWorkspacesLocal()).unreadable).toEqual([]);
  });
});

describe('import limits', () => {
  const event = (i: number) => ({
    id: `e${i}`,
    title: 'x',
    kind: 'expense' as const,
    amount: 1,
    startMonth: 1,
    recurrence: 'monthly' as const,
    endMonth: 12,
    category: 'other' as const,
  });
  const withEvents = (count: number, id = event) => {
    const ws = createBlankWorkspacePreset();
    ws.scenarios[0].events = Array.from({ length: count }, (_, i) => id(i));
    return parseWorkspaceFromJson(JSON.stringify(ws));
  };

  it('accepts the maximum number of events and rejects one more', () => {
    expect(withEvents(MAX_EVENTS_PER_SCENARIO).ok).toBe(true);
    expect(withEvents(MAX_EVENTS_PER_SCENARIO + 1)).toMatchObject({
      ok: false,
      error: expect.stringContaining('Maksimal 200 event per jalur'),
    });
  });

  it('rejects duplicate event ids and duplicate path ids', () => {
    expect(withEvents(2, () => event(0))).toMatchObject({
      ok: false,
      error: expect.stringContaining('Id event harus unik'),
    });
    const ws = createBlankWorkspacePreset();
    ws.scenarios[1].id = ws.scenarios[0].id;
    expect(parseWorkspaceFromJson(JSON.stringify(ws))).toMatchObject({
      ok: false,
      error: expect.stringContaining('Id jalur harus unik'),
    });
  });

  it('rejects text above the size limit', () => {
    expect(parseWorkspaceFromJson(' '.repeat(MAX_IMPORT_BYTES + 1))).toMatchObject({
      ok: false,
      error: expect.stringContaining('terlalu besar'),
    });
  });
});

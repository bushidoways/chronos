import Dexie, { type Table } from 'dexie';
import {
  ChronosWorkspaceSchema,
  type ChronosWorkspace,
  type ScenarioSimulationResult,
} from '../types/chronos';

interface StoredWorkspaceRecord {
  id: string;
  updatedAt: string;
  payload: ChronosWorkspace;
}

/** A stored workspace this version cannot validate. The raw payload is kept so it can be rescued. */
export interface UnreadableWorkspace {
  id: string;
  payload: unknown;
}

interface StoredMetaRecord {
  key: string;
  value: string;
}

class ChronosDatabase extends Dexie {
  workspaces!: Table<StoredWorkspaceRecord, string>;
  meta!: Table<StoredMetaRecord, string>;

  constructor() {
    super('chronos_genesis_db');
    this.version(1).stores({
      workspaces: 'id, updatedAt',
      meta: 'key',
    });
  }
}

let dbInstance: ChronosDatabase | null = null;

function getDb(): ChronosDatabase | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbInstance) {
    dbInstance = new ChronosDatabase();
  }
  return dbInstance;
}

export async function saveWorkspaceLocal(
  workspace: ChronosWorkspace
): Promise<boolean> {
  try {
    const db = getDb();
    if (!db) return false;
    await db.workspaces.put({
      id: workspace.id,
      updatedAt: workspace.updatedAt,
      payload: workspace,
    });
    await db.meta.put({ key: 'active_workspace_id', value: workspace.id });
    return true;
  } catch {
    return false;
  }
}

const BACKUP_MARK = '~cadangan-';

/**
 * Moves an unreadable row to its own key. Left in place, it would be overwritten by the next
 * save under the same id, which is guaranteed for the bundled examples and their fixed ids.
 */
async function setAsideUnreadable(
  db: ChronosDatabase,
  row: StoredWorkspaceRecord
): Promise<UnreadableWorkspace> {
  if (row.id.includes(BACKUP_MARK)) return { id: row.id, payload: row.payload };
  const backupId = `${row.id}${BACKUP_MARK}${row.updatedAt}`;
  await db.transaction('rw', db.workspaces, async () => {
    await db.workspaces.put({ ...row, id: backupId });
    await db.workspaces.delete(row.id);
  });
  return { id: backupId, payload: row.payload };
}

export async function loadAllWorkspacesLocal(): Promise<{
  workspaces: ChronosWorkspace[];
  activeId: string | null;
  unreadable: UnreadableWorkspace[];
}> {
  try {
    const db = getDb();
    if (!db) return { workspaces: [], activeId: null, unreadable: [] };

    const rows = await db.workspaces.orderBy('updatedAt').reverse().toArray();
    const valid: ChronosWorkspace[] = [];
    const unreadable: UnreadableWorkspace[] = [];
    for (const row of rows) {
      const parsed = ChronosWorkspaceSchema.safeParse(row.payload);
      if (parsed.success) {
        // The row key wins: a rescued backup keeps its own id instead of shadowing the original.
        valid.push({ ...parsed.data, id: row.id });
      } else {
        unreadable.push(await setAsideUnreadable(db, row));
      }
    }
    const activeMeta = await db.meta.get('active_workspace_id');
    return {
      workspaces: valid,
      activeId: activeMeta?.value ?? null,
      unreadable,
    };
  } catch {
    return { workspaces: [], activeId: null, unreadable: [] };
  }
}

export async function deleteWorkspaceLocal(id: string): Promise<void> {
  try {
    const db = getDb();
    if (!db) return;
    await db.workspaces.delete(id);
  } catch {
    // Graceful no-op
  }
}

export function serializeWorkspaceToJson(workspace: ChronosWorkspace): string {
  return JSON.stringify(workspace, null, 2);
}

/** Roughly twice the largest file a full workspace (12 decisions, every limit reached) can export. */
export const MAX_IMPORT_BYTES = 10_000_000;
export const IMPORT_TOO_LARGE_MESSAGE = `File terlalu besar (maksimal ${MAX_IMPORT_BYTES / 1_000_000} MB). Pastikan ini file ekspor Chronos.`;

export function parseWorkspaceFromJson(rawText: string):
  | { ok: true; data: ChronosWorkspace }
  | { ok: false; error: string } {
  if (rawText.length > MAX_IMPORT_BYTES) return { ok: false, error: IMPORT_TOO_LARGE_MESSAGE };
  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Format JSON tidak valid. Pastikan file tidak terpotong atau rusak.',
    };
  }

  const parsed = ChronosWorkspaceSchema.safeParse(jsonValue);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    return {
      ok: false,
      error: `Struktur workspace Chronos tidak sesuai (${path}): ${firstIssue?.message ?? 'Data tidak valid'}.`,
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Quote a CSV text cell. Cells starting with = + - @ (or tab / CR) are
 * prefixed with an apostrophe so Excel / Google Sheets show them as text
 * instead of running them as formulas (CSV / formula injection).
 */
export function escapeCsvText(val: string): string {
  const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildLedgerCsv(result: ScenarioSimulationResult): string {
  const header = [
    'Bulan',
    'Pendapatan_Dasar_IDR',
    'Pendapatan_Event_IDR',
    'Total_Pemasukan_IDR',
    'Biaya_Hidup_IDR',
    'Pengeluaran_Event_IDR',
    'Total_Pengeluaran_IDR',
    'Arus_Kas_Bersih_IDR',
    'Saldo_Awal_IDR',
    'Titik_Terendah_Intra_Bulan_IDR',
    'Saldo_Akhir_IDR',
    'Target_Dana_Darurat_IDR',
    'Status_Cadangan',
    'Catatan',
  ].join(',');


  const rows = result.points.map((pt) =>
    [
      pt.month,
      pt.baseIncome,
      pt.eventIncome,
      pt.totalIncome,
      pt.livingExpense,
      pt.eventExpense,
      pt.totalExpense,
      pt.netCashFlow,
      pt.startingBalance,
      pt.intraMonthLowBalance,
      pt.endingBalance,
      pt.emergencyTarget,
      pt.status,
      escapeCsvText(pt.causeNote),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

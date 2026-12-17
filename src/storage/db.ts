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

export async function loadAllWorkspacesLocal(): Promise<{
  workspaces: ChronosWorkspace[];
  activeId: string | null;
}> {
  try {
    const db = getDb();
    if (!db) return { workspaces: [], activeId: null };

    const rows = await db.workspaces.orderBy('updatedAt').reverse().toArray();
    const valid: ChronosWorkspace[] = [];
    for (const row of rows) {
      const parsed = ChronosWorkspaceSchema.safeParse(row.payload);
      if (parsed.success) {
        valid.push(parsed.data);
      }
    }
    const activeMeta = await db.meta.get('active_workspace_id');
    return {
      workspaces: valid,
      activeId: activeMeta?.value ?? null,
    };
  } catch {
    return { workspaces: [], activeId: null };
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

export function parseWorkspaceFromJson(rawText: string):
  | { ok: true; data: ChronosWorkspace }
  | { ok: false; error: string } {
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

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import { formatCompactIDR, formatIDR } from '../engine/formatters';
import { buildPlainTextReport, computeExecutiveSummary } from '../engine/insights';
import { CHRONOS_ROUNDING_SPEC } from '../engine/rounding';
import { describeIncomeSchedule } from '../engine/simulation';
import { analyzeSwitchingPoints } from '../engine/switching';
import { useDialogLifecycle } from '../hooks/useDialogLifecycle';
import { useChronosStore } from '../store/useChronosStore';
import { getScenarioColor } from '../theme/colors';

export function ReportModal() {
  const {
    workspace,
    simulations,
    theme,
    activeScenarioId,
    referenceScenarioId,
    reportModalOpen,
    setReportModalOpen,
    showToast,
  } = useChronosStore();

  const [copied, setCopied] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogLifecycle(reportModalOpen, () => setReportModalOpen(false), closeBtnRef);

  useEffect(() => {
    if (reportModalOpen) setCopied(false);
  }, [reportModalOpen]);

  const activeScenario =
    workspace.scenarios.find((s) => s.id === activeScenarioId) ?? workspace.scenarios[0];
  const refScenario =
    workspace.scenarios.find((s) => s.id === referenceScenarioId) ?? workspace.scenarios[0];

  const summary = useMemo(
    () => computeExecutiveSummary(workspace, simulations),
    [workspace, simulations]
  );

  const switching = useMemo(() => {
    if (!activeScenario || !refScenario) return null;
    return analyzeSwitchingPoints(workspace.snapshot, activeScenario, refScenario);
  }, [workspace.snapshot, activeScenario, refScenario]);

  if (!reportModalOpen || !summary || !activeScenario) return null;

  const handleCopySummary = async () => {
    try {
      const text = buildPlainTextReport(
        workspace,
        simulations,
        activeScenario.name,
        switching
      );
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('Ringkasan keputusan disalin ke clipboard', 'safe');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      showToast('Gagal menyalin otomatis ke clipboard', 'warn');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="chronos-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-5"
      style={{
        backgroundColor: 'rgba(13, 14, 13, 0.58)',
        backdropFilter: 'blur(4px)',
      }}
      onClick={() => setReportModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reportModalTitle"
        onClick={(e) => e.stopPropagation()}
        className="chronos-print-sheet surface-card max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl p-5 sm:p-7"
        style={{
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        {/* Modal Actions (hidden on print) */}
        <div className="print-hidden mb-5 flex flex-wrap items-center justify-between gap-2 border-b pb-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <span
            className="font-mono-num text-[10px] uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            LAPORAN KEPUTUSAN EKSEKUTIF · CHRONOS V0.1 GENESIS
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Ringkasan Disalin' : 'Salin Teks'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-medium"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              aria-label="Tutup laporan ringkas"
              onClick={() => setReportModalOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Briefing Header */}
        <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="reportModalTitle" className="font-editorial text-3xl leading-tight">
              {workspace.title}
            </h2>
            <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {new Date(workspace.updatedAt).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {workspace.decisionQuestion}
          </p>
          <div
            className="font-mono-num flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>Skema: {workspace.schemaVersion}</span>
            <span>Jadwal Kas: {describeIncomeSchedule(workspace.snapshot.incomeSchedule)}</span>
            <span>Pembulatan: {CHRONOS_ROUNDING_SPEC.id}</span>
            <span>Privasi: 100% Lokal (Tanpa Server)</span>
          </div>
        </div>

        {/* Executive Verdict */}
        <div
          className="surface-subtle mt-4 rounded-xl p-4"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <div
            className="font-mono-num text-[10px] font-semibold uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            KESIMPULAN UTAMA
          </div>
          <p className="mt-1 text-sm font-semibold">{summary.headlineVerdict}</p>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {summary.actionAdvice}
          </p>
        </div>

        {/* Snapshot Parameters */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Tabungan Awal
            </div>
            <div className="font-mono-num mt-1 text-sm font-semibold">
              {formatIDR(workspace.snapshot.initialSavings)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Pemasukan / Bln
            </div>
            <div className="font-mono-num mt-1 text-sm font-semibold">
              {formatIDR(workspace.snapshot.baseMonthlyIncome)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Biaya Wajib / Bln
            </div>
            <div className="font-mono-num mt-1 text-sm font-semibold">
              {formatIDR(workspace.snapshot.baseMonthlyExpense)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Runway &amp; Horizon
            </div>
            <div className="font-mono-num mt-1 text-sm font-semibold">
              {summary.runwayMonths.toFixed(1).replace('.', ',')} bln · {workspace.snapshot.horizonMonths} bln
            </div>
          </div>
        </div>

        {/* Scenarios Comparison Table */}
        <div className="mt-5">
          <h3
            className="font-mono-num mb-2 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Perbandingan Seluruh Jalur ({workspace.scenarios.length} Cabang)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--border-strong)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="py-2 pr-2 font-medium">Jalur Keputusan</th>
                  <th className="px-2 py-2 text-right font-medium">Saldo Akhir</th>
                  <th className="px-2 py-2 text-right font-medium">Titik Terendah</th>
                  <th className="px-2 py-2 text-right font-medium">Total Event</th>
                  <th className="py-2 pl-2 font-medium">Status Risiko</th>
                </tr>
              </thead>
              <tbody className="font-mono-num">
                {workspace.scenarios.map((sc) => {
                  const sim = simulations[sc.id];
                  if (!sim) return null;
                  const c = getScenarioColor(theme, sc.colorKey);
                  return (
                    <tr key={sc.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td className="py-2.5 pr-2 font-sans">
                        <div className="flex items-center gap-2 font-semibold">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: c.stroke }}
                          />
                          <span>{sc.name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {sc.description}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-semibold">
                        {formatIDR(sim.endingBalance)}
                      </td>
                      <td
                        className="px-2 py-2.5 text-right"
                        style={{
                          color: sim.lowestBalance < 0 ? 'var(--status-danger)' : 'var(--text-primary)',
                        }}
                      >
                        {formatCompactIDR(sim.lowestBalance)}
                      </td>
                      <td className="px-2 py-2.5 text-right">{sc.events.length}</td>
                      <td className="py-2.5 pl-2 font-sans font-medium">
                        {sim.hasAnyDeficit ? (
                          <span style={{ color: 'var(--status-danger)' }}>
                            Defisit Bln {sim.firstDeficitMonth}
                          </span>
                        ) : sim.hasIntraMonthCrunch ? (
                          <span style={{ color: 'var(--status-warn)' }}>Tipis Intra-Bln</span>
                        ) : sim.monthsBelowReserveCount > 0 ? (
                          <span style={{ color: 'var(--status-warn)' }}>Di Bawah Darurat</span>
                        ) : (
                          <span style={{ color: 'var(--status-safe)' }}>Aman (Solvent)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Switching Point Audit for Selected Branch */}
        {switching && (
          <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="font-mono-num mb-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Syarat Aman &amp; Titik Impas ({activeScenario.name})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
              <div className="surface-subtle rounded-xl p-3">
                <div style={{ color: 'var(--text-muted)' }}>Modal Minimum Bebas Minus</div>
                <div className="font-mono-num mt-1 text-sm font-semibold">
                  {formatIDR(switching.minCapitalNoDeficit)}
                </div>
              </div>
              <div className="surface-subtle rounded-xl p-3">
                <div style={{ color: 'var(--text-muted)' }}>
                  Gaji Target Impas vs {refScenario.shortCode}
                </div>
                <div className="font-mono-num mt-1 text-sm font-semibold">
                  {switching.breakEvenSalary.applicable && switching.breakEvenSalary.value !== null
                    ? `${formatIDR(switching.breakEvenSalary.value)}/bln`
                    : 'Tidak ada titik temu'}
                </div>
              </div>
              <div className="surface-subtle rounded-xl p-3">
                <div style={{ color: 'var(--text-muted)' }}>Batas Maks Biaya / Bln</div>
                <div className="font-mono-num mt-1 text-sm font-semibold">
                  {formatIDR(switching.maxSustainableMonthlyExpense)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

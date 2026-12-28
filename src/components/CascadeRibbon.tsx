import { formatCompactIDR } from '../engine/formatters';
import { computeExecutiveSummary } from '../engine/insights';
import { CHRONOS_ROUNDING_SPEC } from '../engine/rounding';
import { useChronosStore } from '../store/useChronosStore';
import { AnimatedNumber } from './AnimatedNumber';
import { InfoTip } from './InfoTip';

export function CascadeRibbon() {
  const { workspace, simulations, activeScenarioId } = useChronosStore();

  const scenarios = workspace.scenarios;
  const activeScenario =
    scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];

  let insolventCount = 0;
  let intraCrunchCount = 0;

  for (const sc of scenarios) {
    const sim = simulations[sc.id];
    if (!sim) continue;
    if (sim.hasAnyDeficit) insolventCount += 1;
    if (!sim.hasAnyDeficit && sim.hasIntraMonthCrunch) intraCrunchCount += 1;
  }

  // Same rule as the briefing card, so the two summaries can never name different winners.
  const summary = computeExecutiveSummary(workspace, simulations);
  const bestScenario = summary?.bestScenario ?? scenarios[0];
  const bestVal = summary?.bestSim.endingBalance ?? 0;

  return (
    <section
      aria-label="Ringkasan Telemetri Simulasi"
      style={{
        borderBottom: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      <div className="mx-auto grid max-w-[1520px] grid-cols-1 gap-2.5 px-3.5 py-3 sm:px-6 md:grid-cols-3 md:gap-6">
        <div className="flex items-start gap-3">
          <span
            className="font-mono-num pt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            01
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono-num text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                FORECAST · BEST HORIZON
              </span>
              <InfoTip
                label="Best Horizon"
                title="Hasil Tertinggi Tanpa Defisit"
                body="Menampilkan pilihan jalur yang menghasilkan tabungan akhir paling besar sekaligus tetap positif hingga akhir periode simulasi."
              />
              {workspace.isExampleData && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
                  style={{
                    backgroundColor: 'var(--status-warn-bg)',
                    color: 'var(--status-warn)',
                  }}
                >
                  Contoh
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-sm font-medium">
              {bestScenario?.name} (
              <AnimatedNumber value={bestVal} formatter={formatCompactIDR} /> di Bln{' '}
              {workspace.snapshot.horizonMonths})
            </div>
          </div>
        </div>

        <div
          className="flex items-start gap-3 border-t pt-2.5 md:border-l md:border-t-0 md:pl-6 md:pt-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="font-mono-num pt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            02
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="font-mono-num text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                FORECAST · SOLVENCY RISK
              </span>
              <InfoTip
                label="Solvency Risk"
                title="Deteksi Risiko Kekurangan Kas"
                body="Chronos memeriksa saldo akhir bulan dan saldo tengah bulan sebelum gajian masuk. Jalur yang minus langsung diberi tanda peringatan jujur."
              />
            </div>
            <div
              className="mt-0.5 truncate text-sm font-medium"
              style={{
                color:
                  insolventCount > 0
                    ? 'var(--status-danger)'
                    : intraCrunchCount > 0
                      ? 'var(--status-warn)'
                      : 'var(--status-safe)',
              }}
            >
              {insolventCount > 0
                ? `${insolventCount} dari ${scenarios.length} cabang mengalami defisit`
                : intraCrunchCount > 0
                  ? `${intraCrunchCount} cabang sempat minus sebelum gajian`
                  : `Semua ${scenarios.length} cabang solvent sepanjang horizon`}
            </div>
          </div>
        </div>

        <div
          className="flex items-start gap-3 border-t pt-2.5 md:border-l md:border-t-0 md:pl-6 md:pt-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="font-mono-num pt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            03
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="font-mono-num text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                ENGINE · DETERMINISM
              </span>
              <InfoTip
                align="right"
                label="Determinism Engine"
                title="Hitungan Pasti & 100% Lokal"
                body="Setiap angka Rupiah dihitung deterministik (tanpa asumsi utang tersembunyi). Jika dibuka ulang dengan angka yang sama, hasilnya 100% identik."
              />
            </div>
            <div
              className="font-mono-num mt-1 truncate text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Integer IDR · {CHRONOS_ROUNDING_SPEC.id} · Seed #
              {activeScenario?.monteCarloSeed ?? 104729}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

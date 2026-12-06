import { ShieldCheck } from 'lucide-react';
import { formatIDR } from '../engine/formatters';
import { roundRupiah } from '../engine/rounding';
import { useChronosStore } from '../store/useChronosStore';
import type { IncomeSchedule } from '../types/chronos';
import { InfoTip } from './InfoTip';

export function BaseSnapshotRail() {
  const {
    workspace,
    activeScenarioId,
    mobileControlsOpen,
    setMobileControlsOpen,
    updateSnapshot,
    updateIncomeSchedule,
    regenerateScenarioSeed,
    updateScenarioMeta,
  } = useChronosStore();

  const { snapshot } = workspace;
  const { incomeSchedule } = snapshot;
  const activeScenario =
    workspace.scenarios.find((s) => s.id === activeScenarioId) ??
    workspace.scenarios[0];

  const surplus = snapshot.baseMonthlyIncome - snapshot.baseMonthlyExpense;
  const emergencyTarget = roundRupiah(
    snapshot.emergencyFundMonths * snapshot.baseMonthlyExpense
  );
  const runwayNum =
    snapshot.baseMonthlyExpense > 0
      ? snapshot.initialSavings / snapshot.baseMonthlyExpense
      : 0;
  const runway = snapshot.baseMonthlyExpense > 0 ? runwayNum.toFixed(1).replace('.', ',') : '0';
  const reserveRatioPct =
    emergencyTarget > 0
      ? Math.min(100, Math.round((snapshot.initialSavings / emergencyTarget) * 100))
      : 100;

  return (
    <aside
      data-tour-id="base-snapshot"
      aria-label="Kondisi Awal dan Konvensi Genesis"
      className={`${mobileControlsOpen ? 'block' : 'hidden'} surface-card space-y-5 rounded-2xl p-4 sm:p-5 lg:col-span-3 lg:block`}
    >
      <div className="flex items-baseline justify-between">
        <div>
          <span
            className="font-mono-num text-[10px] uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            i. Base Snapshot
          </span>
          <h2 className="font-editorial mt-0.5 text-2xl leading-tight">
            Kondisi Awal
          </h2>
        </div>
        <span
          className="surface-subtle font-mono-num inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ShieldCheck className="h-3 w-3" style={{ color: 'var(--status-safe)' }} />
          <span>100% LOKAL</span>
        </span>
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <label htmlFor="inpStartingSavings" style={{ color: 'var(--text-secondary)' }}>
              Tabungan Awal
            </label>
            <span className="font-mono-num font-medium">
              {formatIDR(snapshot.initialSavings)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100_000_000}
            step={500_000}
            value={Math.min(100_000_000, snapshot.initialSavings)}
            onChange={(e) =>
              updateSnapshot({ initialSavings: Number(e.target.value) })
            }
            aria-label="Slider Tabungan Awal"
            className="chronos-slider"
          />
          <input
            id="inpStartingSavings"
            type="number"
            inputMode="numeric"
            min={0}
            step={500_000}
            value={snapshot.initialSavings}
            onChange={(e) => {
              const v = Math.max(0, Math.round(Number(e.target.value) || 0));
              updateSnapshot({ initialSavings: v });
            }}
            className="field-minimal font-mono-num mt-1"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs">
            <label htmlFor="inpMonthlyIncome" style={{ color: 'var(--text-secondary)' }}>
              Pendapatan Bulanan
            </label>
            <span className="font-mono-num font-medium">
              {formatIDR(snapshot.baseMonthlyIncome)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={50_000_000}
            step={250_000}
            value={Math.min(50_000_000, snapshot.baseMonthlyIncome)}
            onChange={(e) =>
              updateSnapshot({ baseMonthlyIncome: Number(e.target.value) })
            }
            aria-label="Slider Pendapatan Bulanan"
            className="chronos-slider"
          />
          <input
            id="inpMonthlyIncome"
            type="number"
            inputMode="numeric"
            min={0}
            step={250_000}
            value={snapshot.baseMonthlyIncome}
            onChange={(e) => {
              const v = Math.max(0, Math.round(Number(e.target.value) || 0));
              updateSnapshot({ baseMonthlyIncome: v });
            }}
            className="field-minimal font-mono-num mt-1"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs">
            <label htmlFor="inpMonthlyExpense" style={{ color: 'var(--text-secondary)' }}>
              Biaya Hidup / Bulan
            </label>
            <span className="font-mono-num font-medium">
              {formatIDR(snapshot.baseMonthlyExpense)}
            </span>
          </div>
          <input
            type="range"
            min={500_000}
            max={30_000_000}
            step={250_000}
            value={Math.min(30_000_000, snapshot.baseMonthlyExpense)}
            onChange={(e) =>
              updateSnapshot({ baseMonthlyExpense: Number(e.target.value) })
            }
            aria-label="Slider Biaya Hidup"
            className="chronos-slider"
          />
          <input
            id="inpMonthlyExpense"
            type="number"
            inputMode="numeric"
            min={0}
            step={250_000}
            value={snapshot.baseMonthlyExpense}
            onChange={(e) => {
              const v = Math.max(0, Math.round(Number(e.target.value) || 0));
              updateSnapshot({ baseMonthlyExpense: v });
            }}
            className="field-minimal font-mono-num mt-1"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="inpHorizonMonths"
              className="mb-1 block text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Horizon (Bln)
            </label>
            <input
              id="inpHorizonMonths"
              type="number"
              inputMode="numeric"
              min={3}
              max={60}
              step={1}
              value={snapshot.horizonMonths}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) {
                  updateSnapshot({
                    horizonMonths: Math.max(3, Math.min(60, Math.round(n))),
                  });
                }
              }}
              className="field-minimal font-mono-num"
            />
          </div>

          <div>
            <label
              htmlFor="inpEmergencyMonths"
              className="mb-1 block text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Dana Darurat (Bln)
            </label>
            <input
              id="inpEmergencyMonths"
              type="number"
              inputMode="numeric"
              min={0}
              max={24}
              step={1}
              value={snapshot.emergencyFundMonths}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) {
                  updateSnapshot({
                    emergencyFundMonths: Math.max(0, Math.min(24, Math.round(n))),
                  });
                }
              }}
              className="field-minimal font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <div className="mb-0.5 flex justify-between text-[11px]">
              <label htmlFor="rngAnnualRaise" style={{ color: 'var(--text-secondary)' }}>
                Raise / Thn
              </label>
              <span className="font-mono-num">{snapshot.annualIncomeGrowthPct}%</span>
            </div>
            <input
              id="rngAnnualRaise"
              type="range"
              min={0}
              max={20}
              step={1}
              value={snapshot.annualIncomeGrowthPct}
              onChange={(e) =>
                updateSnapshot({ annualIncomeGrowthPct: Number(e.target.value) })
              }
              aria-label="Slider Kenaikan Gaji Tahunan"
              className="chronos-slider"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[11px]">
              <label
                htmlFor="rngAnnualInflation"
                style={{ color: 'var(--text-secondary)' }}
              >
                Inflasi / Thn
              </label>
              <span className="font-mono-num">{snapshot.annualInflationPct}%</span>
            </div>
            <input
              id="rngAnnualInflation"
              type="range"
              min={0}
              max={15}
              step={1}
              value={snapshot.annualInflationPct}
              onChange={(e) =>
                updateSnapshot({ annualInflationPct: Number(e.target.value) })
              }
              aria-label="Slider Inflasi Tahunan"
              className="chronos-slider"
            />
          </div>
        </div>
      </div>

      {/* Genesis Design Conventions: Income Schedule & Seed */}
      <div
        className="space-y-3 pt-4"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-mono-num block text-[10px] uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            ii. Konvensi Genesis
          </span>
          <InfoTip
            align="right"
            label="Konvensi Genesis"
            title="Aturan Jujur Arus Kas"
            body="Pengaturan jadwal uang masuk dan waktu keluarnya tagihan bulanan agar Chronos mendeteksi jika dompet tipis sebelum tanggal gajian tiba."
          />
        </div>

        <div>
          <label
            htmlFor="selPaydayMode"
            className="mb-1 block text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Jadwal Uang Masuk (Konvensi Waktu)
          </label>
          <select
            id="selPaydayMode"
            value={
              incomeSchedule.profileType === 'employee'
                ? 'employee_fixed'
                : incomeSchedule.entrepreneurCadence
            }
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'employee_fixed') {
                updateIncomeSchedule({ profileType: 'employee' });
              } else {
                updateIncomeSchedule({
                  profileType: 'entrepreneur',
                  entrepreneurCadence: val as IncomeSchedule['entrepreneurCadence'],
                });
              }
            }}
            className="field-minimal"
          >
            <option value="employee_fixed">Tanggal Gajian Tetap (Pekerja)</option>
            <option value="split_mid_end">Dua Kali Sebulan (Tgl 15 &amp; Akhir)</option>
            <option value="milestone_interval">Termin Pengusaha (Per N Bulan)</option>
            <option value="monthly">Penerimaan Bulanan (Pengusaha)</option>
          </select>
        </div>

        {incomeSchedule.profileType === 'employee' && (
          <div>
            <label
              htmlFor="inpPaydayDay"
              className="mb-1 block text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Tanggal Gajian (1 s.d. 31)
            </label>
            <input
              id="inpPaydayDay"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={incomeSchedule.paydayDay}
              onChange={(e) => {
                const d = Math.max(1, Math.min(31, Number(e.target.value) || 1));
                updateIncomeSchedule({ paydayDay: d });
              }}
              className="field-minimal font-mono-num"
            />
          </div>
        )}

        {incomeSchedule.profileType === 'entrepreneur' &&
          incomeSchedule.entrepreneurCadence === 'milestone_interval' && (
            <div>
              <label
                htmlFor="inpIntervalMonths"
                className="mb-1 block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Interval Pembayaran Termin (Bulan)
              </label>
              <input
                id="inpIntervalMonths"
                type="number"
                inputMode="numeric"
                min={1}
                max={12}
                value={incomeSchedule.intervalMonths}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(12, Number(e.target.value) || 1));
                  updateIncomeSchedule({ intervalMonths: n });
                }}
                className="field-minimal font-mono-num"
              />
            </div>
          )}

        <div>
          <label
            htmlFor="selExpenseTiming"
            className="mb-1 block text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Sebaran Pengeluaran Dalam Bulan
          </label>
          <select
            id="selExpenseTiming"
            value={incomeSchedule.expenseTiming}
            onChange={(e) =>
              updateIncomeSchedule({
                expenseTiming: e.target.value as IncomeSchedule['expenseTiming'],
              })
            }
            className="field-minimal"
          >
            <option value="uniform_monthly">Merata Sepanjang Bulan</option>
            <option value="front_loaded">Dominan Awal Bulan (Sewa/Cicilan)</option>
            <option value="end_of_month">Dibayar di Akhir Bulan</option>
          </select>
        </div>

        {activeScenario && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <label
                  htmlFor="inpRandomSeed"
                  className="text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Seed Jalur {activeScenario.shortCode} (MC Ready)
                </label>
                <InfoTip
                  align="right"
                  label="Seed Jalur"
                  title="Kode Pengulang Variasi Pita"
                  body="Angka seed ini menjamin grafik Pita Seeded (naik-turun peluang acak) selalu konsisten dan dapat diuji ulang kapan saja."
                />
              </div>
              <button
                type="button"
                onClick={() => regenerateScenarioSeed(activeScenario.id)}
                className="font-mono-num cursor-pointer text-[11px] underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                Acak
              </button>
            </div>
            <input
              id="inpRandomSeed"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={activeScenario.monteCarloSeed}
              onChange={(e) => {
                const seed = Math.max(
                  1,
                  Math.min(2_147_483_647, Math.round(Number(e.target.value) || 1))
                );
                updateScenarioMeta(activeScenario.id, { monteCarloSeed: seed });
              }}
              className="field-minimal font-mono-num"
            />
          </div>
        )}
      </div>

      {/* Baseline Summary & Reserve Health Gauge */}
      <div
        className="space-y-2.5 pt-4 text-xs"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="flex justify-between">
          <span style={{ color: 'var(--text-muted)' }}>Surplus Bulanan Dasar</span>
          <span
            className="font-mono-num font-medium"
            style={{
              color: surplus >= 0 ? 'var(--status-safe)' : 'var(--status-danger)',
            }}
          >
            {surplus >= 0 ? '+' : ''}
            {formatIDR(surplus)}
          </span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--text-muted)' }}>Target Dana Darurat</span>
          <span className="font-mono-num font-medium">
            {formatIDR(emergencyTarget)}
          </span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--text-muted)' }}>Runway Kas Awal</span>
          <span className="font-mono-num font-medium">{runway} bulan</span>
        </div>

        {/* Visual Emergency Fund Meter for everyday clarity */}
        <div className="surface-subtle space-y-1.5 rounded-xl p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: 'var(--text-secondary)' }}>Ketahanan Cadangan Awal</span>
            <span
              className="font-mono-num font-semibold"
              style={{
                color:
                  reserveRatioPct >= 100
                    ? 'var(--status-safe)'
                    : reserveRatioPct >= 50
                      ? 'var(--status-warn)'
                      : 'var(--status-danger)',
              }}
            >
              {reserveRatioPct}%
            </span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--border-subtle)' }}
            role="progressbar"
            aria-label="Persentase kecukupan dana darurat awal"
            aria-valuenow={reserveRatioPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${reserveRatioPct}%`,
                backgroundColor:
                  reserveRatioPct >= 100
                    ? 'var(--status-safe)'
                    : reserveRatioPct >= 50
                      ? 'var(--status-warn)'
                      : 'var(--status-danger)',
              }}
            />
          </div>
          <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            {emergencyTarget === 0
              ? 'Target dana darurat disetel 0 bulan.'
              : snapshot.initialSavings >= emergencyTarget
                ? `Cukup menutup ${snapshot.emergencyFundMonths} bln biaya hidup tanpa gaji.`
                : `Menutup ${runway} dari target ${snapshot.emergencyFundMonths} bulan biaya hidup.`}
          </p>
        </div>
      </div>

      {/* Mobile-only done button */}
      <button
        type="button"
        onClick={() => setMobileControlsOpen(false)}
        className="min-h-[42px] w-full rounded-full text-xs font-medium lg:hidden"
        style={{
          backgroundColor: 'var(--cta-bg)',
          color: 'var(--cta-ink)',
        }}
      >
        Tutup &amp; Lihat Hasil Simulasi
      </button>
    </aside>
  );
}

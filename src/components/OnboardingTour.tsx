import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useChronosStore } from '../store/useChronosStore';

interface TourStepConfig {
  id: string;
  targetId: string;
  badge: string;
  title: string;
  body: string;
  tip: string;
}

const TOUR_STEPS: TourStepConfig[] = [
  {
    id: 'snapshot',
    targetId: 'base-snapshot',
    badge: '01 / 06 · KONDISI AWAL',
    title: 'Atur Kondisi Nyata & Jadwal Uang Masuk',
    body: 'Mulai dengan memasukkan tabungan awal, pendapatan, dan biaya hidup bulanan. Di Konvensi Genesis, tentukan tanggal gajian pekerja atau termin pengusaha agar mesin tidak mengasumsikan jadwal fiktif.',
    tip: 'Coba ubah tanggal gajian ke Tgl 25 untuk melihat bagaimana jeda sebelum gajian bisa menekan saldo di tengah bulan.',
  },
  {
    id: 'timeline-map',
    targetId: 'timeline-map',
    badge: '02 / 06 · PETA PARALEL',
    title: 'Jelajahi Cabang Masa Depan & Pemindai Waktu',
    body: 'Chronos membandingkan beberapa jalan hidup sekaligus dari satu titik keputusan hari ini. Geser pemindai waktu di bawah peta untuk melacak kondisi setiap jalur dari bulan ke bulan.',
    tip: 'Klik tombol Putar atau lompat ke Bulan ke-3 untuk melihat jalur mana yang mulai kehabisan kas.',
  },
  {
    id: 'deficit',
    targetId: 'deficit-banner',
    badge: '03 / 06 · DEFICIT HONESTY',
    title: 'Kejujuran Defisit Tanpa Utang Tersembunyi',
    body: 'Jika sebuah jalur kehabisan uang sebelum gaji baru masuk, Chronos menandainya secara terbuka dengan banner DEFICIT HONESTY—tidak menyembunyikan minus atau menganggap utang tersedia otomatis.',
    tip: 'Perhatikan Jalur B (Resign): pada bulan ke-3 saldonya menyentuh -Rp1,5 jt jika modal awal Rp15 jt.',
  },
  {
    id: 'trajectory',
    targetId: 'trajectory-zone',
    badge: '04 / 06 · ANALISIS LINTASAN',
    title: 'Audit Grafik, Komparasi, Ledger & Pita Seeded',
    body: 'Ubah sudut pandang proyeksi lewat empat tab: Grafik kurva saldo (termasuk Pita Seeded berbasis seed deterministik), tabel Komparasi, Buku Besar bulanan (ekspor CSV), dan Tornado Sensitivitas.',
    tip: 'Klik titik mana pun pada grafik untuk langsung memindahkan kursor waktu ke bulan tersebut.',
  },
  {
    id: 'switching',
    targetId: 'switching-zone',
    badge: '05 / 06 · AMBANG KRITIS',
    title: 'Temukan Titik Impas (Switching Point)',
    body: 'Chronos tidak hanya menebak pilihan terbaik, melainkan menghitung syarat matematis agar pilihan berisiko menjadi aman—mulai dari modal awal minimum hingga gaji baru impas.',
    tip: 'Klik tombol Uji Modal Rp16,5 jt untuk melihat bagaimana tambahan modal Rp1,5 jt langsung menyehatkan Jalur B.',
  },
  {
    id: 'inspector',
    targetId: 'branch-inspector',
    badge: '06 / 06 · FORK & EVENT LOKAL',
    title: 'Sisipkan Kejutan Hidup & Cabangkan Tanpa Merusak Induk',
    body: 'Tambahkan biaya pelatihan, bonus, proyek sampingan, atau jeda gaji pada cabang pilihan Anda, atau klik Fork Cabang untuk menguji skenario baru. Semua tersimpan lokal di perangkat Anda.',
    tip: 'Gunakan Export / Import JSON kapan saja untuk mencadangkan atau memindahkan simulasi Anda.',
  },
];

export function OnboardingBanner() {
  const {
    tourBannerDismissed,
    tourActive,
    startTour,
    dismissTourBanner,
  } = useChronosStore();

  if (tourBannerDismissed || tourActive) return null;

  return (
    <div
      className="mx-auto mt-4 w-full max-w-[1520px] px-4 sm:px-6"
      role="region"
      aria-label="Pengantar pengguna baru Chronos"
    >
      <div
        className="surface-card flex flex-col justify-between gap-3 rounded-2xl px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
        style={{ borderColor: 'var(--border-strong)' }}
      >
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold sm:text-sm">
              Baru menggunakan Chronos?
            </div>
            <p
              className="mt-0.5 text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              Ikuti tur interaktif 6 langkah untuk mencoba pemindai waktu, deteksi defisit, dan kalkulator titik impas secara langsung—100% lokal di perangkat Anda.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startTour(0)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            <Play className="h-3.5 w-3.5" />
            <span>Mulai Panduan Interaktif</span>
          </button>
          <button
            type="button"
            onClick={dismissTourBanner}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border px-4 text-xs font-medium"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            Lewati
          </button>
        </div>
      </div>
    </div>
  );
}

export function OnboardingTour() {
  const {
    tourActive,
    tourStep,
    setTourStep,
    closeTour,
    workspace,
    setMobileControlsOpen,
    updateIncomeSchedule,
    setSelectedMonth,
    setIsPlaying,
    setActiveScenarioId,
    setTrajectorySubTab,
    showSeededBand,
    setShowSeededBand,
    updateSnapshot,
    loadCareerPreset,
    createNewBlankWorkspace,
  } = useChronosStore();

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const currentStep = TOUR_STEPS[tourStep] ?? TOUR_STEPS[0];

  // Highlight active target element & scroll smoothly into view
  useEffect(() => {
    if (!tourActive) return;

    // On mobile, auto-expand Base Snapshot rail when inspecting step 0
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileControlsOpen(tourStep === 0);
    }

    setActionFeedback(null);

    const applyHighlight = () => {
      document
        .querySelectorAll('.tour-highlight-active')
        .forEach((el) => el.classList.remove('tour-highlight-active'));

      let targetEl = document.querySelector(
        `[data-tour-id="${currentStep.targetId}"]`
      );
      if (!targetEl && currentStep.targetId === 'deficit-banner') {
        targetEl = document.querySelector('[data-tour-id="timeline-map"]');
      }
      if (targetEl instanceof HTMLElement) {
        targetEl.classList.add('tour-highlight-active');
        if (typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    };

    const timer = window.setTimeout(applyHighlight, 90);
    return () => {
      window.clearTimeout(timer);
      document
        .querySelectorAll('.tour-highlight-active')
        .forEach((el) => el.classList.remove('tour-highlight-active'));
    };
  }, [tourActive, tourStep, currentStep.targetId, setMobileControlsOpen]);

  // Keyboard support: Escape closes, Left/Right moves steps when focused outside inputs
  useEffect(() => {
    if (!tourActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTour(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourActive, closeTour]);

  if (!tourActive) return null;

  const isDay25 = workspace.snapshot.incomeSchedule.paydayDay === 25;

  const handleInteractiveTry = () => {
    if (tourStep === 0) {
      const nextDay = isDay25 ? 1 : 25;
      updateIncomeSchedule({ profileType: 'employee', paydayDay: nextDay });
      setActionFeedback(
        nextDay === 25
          ? 'Tanggal gajian diubah ke Tgl 25. Perhatikan indikator tekanan kas sebelum gajian.'
          : 'Tanggal gajian dikembalikan ke Tgl 1.'
      );
      return;
    }

    if (tourStep === 1) {
      setSelectedMonth(0);
      setIsPlaying(true);
      setActionFeedback('Pemindai waktu dijalankan otomatis dari Bulan 0 hingga akhir horizon.');
      return;
    }

    if (tourStep === 2) {
      const b = workspace.scenarios.find((s) => s.shortCode === 'B') ?? workspace.scenarios[0];
      if (b) setActiveScenarioId(b.id);
      setIsPlaying(false);
      setSelectedMonth(3);
      setActionFeedback('Fokus diarahkan ke Jalur B pada Bulan ke-3 (-Rp1,5 jt).');
      return;
    }

    if (tourStep === 3) {
      setTrajectorySubTab('ledger');
      setShowSeededBand(!showSeededBand);
      setActionFeedback(
        'Tab dialihkan ke Ledger untuk audit bulanan dan status Pita Seeded diperbarui.'
      );
      return;
    }

    if (tourStep === 4) {
      if (workspace.snapshot.initialSavings < 16_500_000) {
        updateSnapshot({ initialSavings: 16_500_000 });
        setActionFeedback(
          'Modal awal diuji pada Rp16.500.000 — Jalur B kini bebas dari saldo negatif.'
        );
      } else {
        loadCareerPreset();
        setActionFeedback('Studi kasus dikembalikan ke modal awal Rp15.000.000.');
      }
      return;
    }

    if (tourStep === 5) {
      loadCareerPreset();
      setTrajectorySubTab('chart');
      setShowSeededBand(false);
      setActionFeedback('Studi kasus contoh dimuat ulang agar siap Anda eksplorasi.');
    }
  };

  const tryButtonLabel =
    tourStep === 0
      ? isDay25
        ? 'Kembalikan Gajian Tgl 1'
        : 'Coba Gajian Tgl 25'
      : tourStep === 1
        ? 'Putar Simulasi Waktu'
        : tourStep === 2
          ? 'Lihat Jalur B @ Bln 3'
          : tourStep === 3
            ? 'Buka Ledger Audit'
            : tourStep === 4
              ? workspace.snapshot.initialSavings < 16_500_000
                ? 'Uji Modal Impas Rp16,5 jt'
                : 'Reset ke Rp15 jt'
              : 'Reset Studi Kasus Contoh';

  return (
    <AnimatePresence>
      <motion.aside
        key="chronos-onboarding-coach"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 18 }}
        transition={{ duration: 0.2 }}
        role="dialog"
        aria-modal="false"
        aria-label={`Panduan Interaktif Chronos: ${currentStep.title}`}
        className="surface-card safe-bottom-pad fixed inset-x-3 bottom-3 z-40 rounded-2xl p-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[410px] sm:p-5"
        style={{
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        {/* Step Progress Strip */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <span
            className="font-mono-num text-[10px] font-semibold uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            {currentStep.badge}
          </span>
          <button
            type="button"
            onClick={() => closeTour(true)}
            aria-label="Tutup panduan interaktif"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Visual Step Indicator Dots */}
        <div className="mb-3 grid grid-cols-6 gap-1.5" aria-hidden="true">
          {TOUR_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setTourStep(idx)}
              className="h-1.5 rounded-full transition-colors"
              style={{
                backgroundColor:
                  idx <= tourStep ? 'var(--text-primary)' : 'var(--border-subtle)',
              }}
            />
          ))}
        </div>

        <h3 className="font-editorial text-2xl leading-tight">
          {currentStep.title}
        </h3>
        <p
          className="mt-1.5 text-xs leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          {currentStep.body}
        </p>

        <div
          className="surface-subtle mt-3 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          <strong style={{ color: 'var(--text-primary)' }}>Tip:</strong>{' '}
          {currentStep.tip}
        </div>

        {/* Interactive Demo Trigger */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleInteractiveTry}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {tourStep === 5 ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{tryButtonLabel}</span>
          </button>

          {tourStep === 5 && (
            <button
              type="button"
              onClick={() => {
                createNewBlankWorkspace();
                closeTour(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>Mulai Simulasi Kosong</span>
            </button>
          )}
        </div>

        {actionFeedback && (
          <div
            role="status"
            className="mt-2.5 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--status-safe-bg)',
              color: 'var(--status-safe)',
            }}
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* Navigation Footer */}
        <div
          className="mt-4 flex items-center justify-between gap-2 pt-3"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            disabled={tourStep === 0}
            onClick={() => setTourStep(tourStep - 1)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full border px-3.5 text-xs font-medium disabled:opacity-35"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </button>

          {tourStep < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setTourStep(tourStep + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-medium"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <span>Lanjut</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => closeTour(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-medium"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Selesai</span>
            </button>
          )}
        </div>
      </motion.aside>
    </AnimatePresence>
  );
}

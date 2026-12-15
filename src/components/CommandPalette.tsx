import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  GitFork,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Timer,
  Undo2,
  X,
} from 'lucide-react';
import { useChronosStore } from '../store/useChronosStore';

interface CommandAction {
  id: string;
  label: string;
  group: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    toggleTheme,
    theme,
    workspace,
    activeScenarioId,
    selectedMonth,
    setSelectedMonth,
    setIsPlaying,
    forkScenarioAtMonth,
    addScenario,
    setJsonModalOpen,
    setQuickStartOpen,
    setReportModalOpen,
    setLockDecisionOpen,
    undo,
    historyPast,
    loadCareerPreset,
    createNewBlankWorkspace,
    showSeededBand,
    setShowSeededBand,
    startTour,
  } = useChronosStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!useChronosStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [setCommandPaletteOpen]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandPaletteOpen]);

  const actions = useMemo<CommandAction[]>(() => {
    const horizon = workspace.snapshot.horizonMonths;
    return [
      {
        id: 'act-quickstart',
        label: 'Sesuaikan Data Saya / Pilih Studi Kasus Nyata',
        group: 'Mulai Cepat',
        icon: SlidersHorizontal,
        run: () => setQuickStartOpen(true),
      },
      {
        id: 'act-lock-decision',
        label: 'Kunci Keputusan ke Decision Blackbox',
        group: 'Ekspor',
        icon: Lock,
        run: () => setLockDecisionOpen(true),
      },
      {
        id: 'act-report',
        label: 'Buka Laporan Ringkasan Keputusan (Cetak / PDF)',
        group: 'Ekspor',
        icon: FileText,
        run: () => setReportModalOpen(true),
      },
      {
        id: 'act-tour',
        label: 'Buka Panduan Interaktif (6 Langkah)',
        group: 'Bantuan',
        icon: Search,
        run: () => startTour(0),
      },
      ...(historyPast.length > 0
        ? [
            {
              id: 'act-undo',
              label: 'Urungkan Perubahan Terakhir (Undo · Ctrl+Z)',
              group: 'Riwayat',
              icon: Undo2,
              run: () => undo(),
            },
          ]
        : []),
      {
        id: 'act-fork',
        label: `Cabangkan Jalur Aktif dari Bulan ke-${Math.max(1, selectedMonth)}`,
        group: 'Simulasi',
        icon: GitFork,
        run: () => forkScenarioAtMonth(activeScenarioId, Math.max(1, selectedMonth)),
      },
      {
        id: 'act-add-sc',
        label: 'Tambah Jalur Skenario Baru',
        group: 'Simulasi',
        icon: Plus,
        run: () => addScenario(),
      },
      {
        id: 'act-band',
        label: showSeededBand
          ? 'Sembunyikan Pita Variasi Seeded'
          : 'Tampilkan Pita Variasi Seeded (P10–P90)',
        group: 'Simulasi',
        icon: Timer,
        run: () => setShowSeededBand(!showSeededBand),
      },
      {
        id: 'jump-0',
        label: 'Lompat Pemindai Waktu ke Bulan 0 (Awal)',
        group: 'Waktu',
        icon: Timer,
        run: () => {
          setIsPlaying(false);
          setSelectedMonth(0);
        },
      },
      {
        id: 'jump-3',
        label: 'Lompat Pemindai Waktu ke Bulan ke-3',
        group: 'Waktu',
        icon: Timer,
        run: () => {
          setIsPlaying(false);
          setSelectedMonth(Math.min(3, horizon));
        },
      },
      {
        id: 'jump-end',
        label: `Lompat Pemindai Waktu ke Akhir Horizon (Bulan ${horizon})`,
        group: 'Waktu',
        icon: Timer,
        run: () => {
          setIsPlaying(false);
          setSelectedMonth(horizon);
        },
      },
      {
        id: 'act-json',
        label: 'Ekspor / Impor Workspace JSON',
        group: 'Data Lokal',
        icon: Download,
        run: () => setJsonModalOpen(true),
      },
      {
        id: 'act-theme',
        label:
          theme === 'light'
            ? 'Ganti ke Tema Gelap (Obsidian)'
            : 'Ganti ke Tema Terang (Alabaster)',
        group: 'Tampilan',
        icon: theme === 'light' ? Moon : Sun,
        run: () => toggleTheme(),
      },
      {
        id: 'act-preset',
        label: 'Reset ke Studi Kasus Contoh (Transisi Karier)',
        group: 'Workspace',
        icon: RotateCcw,
        run: () => loadCareerPreset(),
      },
      {
        id: 'act-blank',
        label: 'Buat Simulasi Workspace Baru',
        group: 'Workspace',
        icon: Plus,
        run: () => createNewBlankWorkspace(),
      },
    ];
  }, [
    workspace.snapshot.horizonMonths,
    selectedMonth,
    activeScenarioId,
    theme,
    showSeededBand,
    setShowSeededBand,
    forkScenarioAtMonth,
    addScenario,
    setIsPlaying,
    setSelectedMonth,
    setJsonModalOpen,
    setQuickStartOpen,
    setReportModalOpen,
    setLockDecisionOpen,
    undo,
    historyPast.length,
    startTour,
    toggleTheme,
    loadCareerPreset,
    createNewBlankWorkspace,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!commandPaletteOpen) return null;

  const execute = (action: CommandAction | undefined) => {
    if (!action) return;
    action.run();
    setCommandPaletteOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-20 backdrop-blur-sm"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Palet Perintah Chronos"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setCommandPaletteOpen(false);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((prev) =>
              filtered.length === 0 ? 0 : (prev + 1) % filtered.length
            );
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((prev) =>
              filtered.length === 0
                ? 0
                : (prev - 1 + filtered.length) % filtered.length
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[selectedIndex]);
          }
        }}
        className="surface-card w-full max-w-lg overflow-hidden rounded-2xl"
        style={{
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Ketik perintah (mis. cabangkan, tema, seeded, bulan)..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            aria-label="Tutup palet perintah"
            onClick={() => setCommandPaletteOpen(false)}
            className="rounded p-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div
              className="p-6 text-center text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              Tidak ada perintah yang cocok dengan &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(item)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--bg-elevated)'
                      : 'transparent',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span
                    className="font-mono-num rounded px-1.5 py-0.5 text-[10px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

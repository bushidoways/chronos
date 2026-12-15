import { useEffect, useRef, useState } from 'react';
import {
  Command,
  FileText,
  FolderOpen,
  HelpCircle,
  Lock,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useChronosStore } from '../store/useChronosStore';

export function HeaderBar() {
  const {
    workspace,
    savedWorkspaces,
    historyPast,
    historyFuture,
    theme,
    storageStatus,
    mobileControlsOpen,
    setMobileControlsOpen,
    toggleTheme,
    setCommandPaletteOpen,
    setJsonModalOpen,
    setQuickStartOpen,
    setReportModalOpen,
    setLockDecisionOpen,
    undo,
    redo,
    startTour,
    loadCareerPreset,
    createNewBlankWorkspace,
    switchWorkspace,
    deleteSavedWorkspace,
  } = useChronosStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  return (
    <header
      className="header-glass sticky top-0 z-30"
      style={{ borderBottom: '1px solid var(--border-subtle)' }}
    >
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-6 sm:py-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2 sm:gap-3">
          <span className="font-editorial text-2xl leading-none tracking-tight">
            Chronos
          </span>
          <span
            className="font-mono-num text-[11px] uppercase tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            V0.1 Genesis
          </span>
          <span className="hidden text-xs md:inline" style={{ color: 'var(--text-muted)' }}>
            /
          </span>
          <span
            className="hidden truncate text-xs md:inline"
            style={{ color: 'var(--text-secondary)' }}
          >
            Explore the future before you commit to it.
          </span>

          {/* Workspace Picker Pill */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors sm:px-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <FolderOpen className="h-3 w-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <span className="max-w-[115px] truncate sm:max-w-[190px]">
                {workspace.title}
              </span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Daftar workspace lokal"
                className="surface-card absolute left-0 z-50 mt-2 w-[min(20rem,calc(100vw-1.75rem))] rounded-2xl p-2"
                style={{
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-elevated)',
                }}
              >
                <div
                  className="flex items-center justify-between px-2.5 py-1.5 font-mono-num text-[10px] uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>Workspace Tersimpan</span>
                  <span>{storageStatus === 'saved_local' ? 'IndexedDB' : 'Memori'}</span>
                </div>

                <div className="max-h-52 space-y-1 overflow-y-auto py-1">
                  {savedWorkspaces.map((item) => {
                    const isCurrent = item.id === workspace.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-1 rounded-xl px-2 py-1.5"
                        style={{
                          backgroundColor: isCurrent
                            ? 'var(--bg-elevated)'
                            : 'transparent',
                        }}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            switchWorkspace(item.id);
                            setMenuOpen(false);
                          }}
                          className="flex min-w-0 flex-1 flex-col text-left"
                        >
                          <span className="truncate text-xs font-medium">
                            {item.title}
                          </span>
                          <span
                            className="font-mono-num text-[10.5px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {item.scenarios.length} jalur · {item.snapshot.horizonMonths} bln
                            {item.isExampleData ? ' · Contoh' : ''}
                          </span>
                        </button>
                        {savedWorkspaces.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Hapus workspace ${item.title}`}
                            onClick={() => {
                              if (
                                (item.decisions?.length ?? 0) > 0 &&
                                !window.confirm(
                                  'Workspace ini berisi keputusan yang dikunci beserta data aktualnya. Hapus permanen?'
                                )
                              ) {
                                return;
                              }
                              deleteSavedWorkspace(item.id);
                            }}
                            className="rounded p-1.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div
                  className="my-1.5 h-px"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />

                <div className="space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickStartOpen(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                    <span>Isi Data Saya / Studi Kasus (4)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      createNewBlankWorkspace();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium"
                  >
                    <span>+ Buat Simulasi Kosong</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      loadCareerPreset();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Muat Studi Kasus Contoh</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Editorial Action Pills */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            className={`${
              historyPast.length > 0 || historyFuture.length > 0 ? 'flex' : 'hidden sm:flex'
            } items-center gap-1`}
          >
            <button
              type="button"
              disabled={historyPast.length === 0}
              onClick={undo}
              title="Batalkan perubahan terakhir (Ctrl+Z)"
              aria-label="Urungkan perubahan terakhir (Undo)"
              className="btn-tactile inline-flex h-[38px] w-[38px] items-center justify-center rounded-full border disabled:opacity-35"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={historyFuture.length === 0}
              onClick={redo}
              title="Terapkan ulang perubahan (Ctrl+Shift+Z)"
              aria-label="Terapkan ulang perubahan (Redo)"
              className="btn-tactile inline-flex h-[38px] w-[38px] items-center justify-center rounded-full border disabled:opacity-35"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileControlsOpen(!mobileControlsOpen)}
            aria-expanded={mobileControlsOpen}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center rounded-full border px-3 text-xs font-medium lg:hidden"
            style={{
              backgroundColor: mobileControlsOpen
                ? 'var(--bg-elevated)'
                : 'transparent',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            Parameter
          </button>

          <button
            type="button"
            onClick={() => startTour(0)}
            aria-label="Buka panduan interaktif pengguna baru"
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => setLockDecisionOpen(true)}
            className="btn-tactile hidden min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium lg:inline-flex"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Kunci keputusan</span>
          </button>

          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="btn-tactile hidden min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium xl:inline-flex"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Laporan</span>
          </button>

          <button
            type="button"
            onClick={loadCareerPreset}
            className="btn-tactile hidden min-h-[38px] items-center justify-center rounded-full border px-3.5 text-xs font-medium sm:inline-flex"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            Reset
          </button>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Buka palet perintah (Command Palette)"
            className="btn-tactile hidden min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium md:inline-flex"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <Command className="h-3.5 w-3.5" />
            <span className="font-mono-num text-[11px]">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => setJsonModalOpen(true)}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center rounded-full border px-3 text-xs font-medium sm:px-3.5"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            JSON
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'light'
                ? 'Ubah ke tema gelap Obsidian'
                : 'Ubah ke tema terang Alabaster'
            }
            aria-pressed={theme === 'dark'}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center rounded-full border px-3.5 text-xs font-medium hover:opacity-90 sm:px-4"
            style={{
              backgroundColor: 'var(--cta-bg)',
              borderColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            {theme === 'light' ? 'Obsidian' : 'Alabaster'}
          </button>
        </div>
      </div>
    </header>
  );
}

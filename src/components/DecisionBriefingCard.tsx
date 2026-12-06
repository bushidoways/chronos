import { useMemo, useState, type FormEvent } from 'react';
import {
  FileText,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCompactIDR } from '../engine/formatters';
import { computeExecutiveSummary } from '../engine/insights';
import { useChronosStore } from '../store/useChronosStore';

export function DecisionBriefingCard() {
  const {
    workspace,
    simulations,
    lastSavedAt,
    storageStatus,
    updateWorkspaceMeta,
    setQuickStartOpen,
    setReportModalOpen,
  } = useChronosStore();

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(workspace.title);
  const [draftQuestion, setDraftQuestion] = useState(workspace.decisionQuestion);

  const summary = useMemo(
    () => computeExecutiveSummary(workspace, simulations),
    [workspace, simulations]
  );

  const savedTimeLabel = useMemo(() => {
    if (!lastSavedAt) return null;
    try {
      return new Date(lastSavedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [lastSavedAt]);

  const handleOpenEdit = () => {
    setDraftTitle(workspace.title);
    setDraftQuestion(workspace.decisionQuestion);
    setEditing(true);
  };

  const handleSaveMeta = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim() || workspace.title;
    const cleanQuestion = draftQuestion.trim() || workspace.decisionQuestion;
    updateWorkspaceMeta({ title: cleanTitle, decisionQuestion: cleanQuestion });
    setEditing(false);
  };

  if (!summary) return null;

  return (
    <section
      aria-label="Ringkasan Keputusan Aktif"
      className="mx-auto mt-4 w-full max-w-[1520px] px-3.5 sm:px-6"
    >
      <div className="surface-card overflow-hidden rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          {/* Left: Workspace Title, Decision Question, and Plain Verdict */}
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono-num text-[10px] uppercase tracking-widest"
                style={{ color: 'var(--text-muted)' }}
              >
                KEPUTUSAN AKTIF
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor: workspace.isExampleData
                    ? 'var(--status-warn-bg)'
                    : 'var(--status-safe-bg)',
                  color: workspace.isExampleData
                    ? 'var(--status-warn)'
                    : 'var(--status-safe)',
                }}
              >
                {workspace.isExampleData ? 'Studi Kasus Contoh' : 'Simulasi Pribadi'}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-num text-[10px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ShieldCheck className="h-3 w-3" style={{ color: 'var(--status-safe)' }} />
                <span>
                  {storageStatus === 'saved_local'
                    ? savedTimeLabel
                      ? `100% Lokal · Tersimpan ${savedTimeLabel}`
                      : '100% Lokal · IndexedDB'
                    : 'Mode Lokal Browser'}
                </span>
              </span>
            </div>

            {editing ? (
              <form onSubmit={handleSaveMeta} className="space-y-2.5 pt-1">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="inpWorkspaceTitle"
                      className="mb-1 block text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Judul Simulasi
                    </label>
                    <input
                      id="inpWorkspaceTitle"
                      type="text"
                      maxLength={100}
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="field-minimal"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inpDecisionQuestion"
                      className="mb-1 block text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Pertanyaan Keputusan Utama
                    </label>
                    <input
                      id="inpDecisionQuestion"
                      type="text"
                      maxLength={240}
                      value={draftQuestion}
                      onChange={(e) => setDraftQuestion(e.target.value)}
                      className="field-minimal"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="btn-tactile inline-flex min-h-[36px] items-center rounded-full px-4 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--cta-bg)',
                      color: 'var(--cta-ink)',
                    }}
                  >
                    Simpan Judul
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3.5 text-xs font-medium"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Batal</span>
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h1 className="font-editorial text-2xl leading-tight sm:text-[28px]">
                    {workspace.title}
                  </h1>
                  <button
                    type="button"
                    onClick={handleOpenEdit}
                    aria-label="Ubah judul dan pertanyaan simulasi"
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Ubah</span>
                  </button>
                </div>
                <p
                  className="mt-1 text-xs leading-relaxed sm:text-[13px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {workspace.decisionQuestion}
                </p>
              </div>
            )}

            {/* Plain-Language Conclusion Strip */}
            <div
              className="surface-subtle rounded-xl p-3 sm:p-3.5"
              style={{
                borderColor:
                  summary.deficitCount === workspace.scenarios.length
                    ? 'var(--status-danger)'
                    : 'var(--border-subtle)',
              }}
            >
              <div className="flex flex-wrap items-start gap-2.5">
                <Sparkles
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{
                    color:
                      summary.safeCount > 0 ? 'var(--status-safe)' : 'var(--status-danger)',
                  }}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-semibold sm:text-[13px]">
                    Kesimpulan Cepat: {summary.headlineVerdict}
                  </div>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {summary.actionAdvice}
                  </p>
                </div>
              </div>

              <div
                className="font-mono-num mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-[11px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>
                  Daya tahan tanpa gaji:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {summary.runwayMonths.toFixed(1).replace('.', ',')} bln
                  </strong>
                </span>
                <span>
                  Target darurat:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {summary.emergencyTarget > 0
                      ? `${summary.reserveCoveragePct}% (${formatCompactIDR(
                          summary.emergencyTarget
                        )})`
                      : 'Opsional (0 bln)'}
                  </strong>
                </span>
                <span>
                  Jalur bebas minus:{' '}
                  <strong
                    style={{
                      color:
                        summary.safeCount === workspace.scenarios.length
                          ? 'var(--status-safe)'
                          : summary.safeCount > 0
                            ? 'var(--status-warn)'
                            : 'var(--status-danger)',
                    }}
                  >
                    {summary.safeCount}/{workspace.scenarios.length}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right: Everyday Quick Actions */}
          <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
            <button
              type="button"
              onClick={() => setQuickStartOpen(true)}
              className="btn-tactile inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-medium lg:flex-initial"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Isi Data Saya &amp; Contoh</span>
            </button>
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="btn-tactile inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-medium lg:flex-initial"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>Laporan Ringkas / PDF</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

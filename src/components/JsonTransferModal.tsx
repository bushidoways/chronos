import { useEffect, useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import {
  IMPORT_TOO_LARGE_MESSAGE,
  MAX_IMPORT_BYTES,
  parseWorkspaceFromJson,
  serializeWorkspaceToJson,
} from '../storage/db';
import { useChronosStore } from '../store/useChronosStore';

export function JsonTransferModal() {
  const {
    workspace,
    jsonModalOpen,
    setJsonModalOpen,
    importWorkspaceData,
  } = useChronosStore();

  const [rawInput, setRawInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!jsonModalOpen) return;
    setError(null);
    setSuccess(null);
    setCopied(false);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJsonModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [jsonModalOpen, setJsonModalOpen]);

  if (!jsonModalOpen) return null;

  const currentJson = serializeWorkspaceToJson(workspace);

  const handleDownload = () => {
    const blob = new Blob([currentJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronos-${workspace.id}-v0.1.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSuccess('File JSON workspace berhasil diunduh.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Gagal menyalin otomatis. Gunakan tombol Unduh JSON.');
    }
  };

  const handleImportText = (text: string) => {
    const parsed = parseWorkspaceFromJson(text);
    if (!parsed.ok) {
      setError(parsed.error);
      setSuccess(null);
      return;
    }
    const { savedWorkspaces, workspace: current } = useChronosStore.getState();
    const target = [current, ...savedWorkspaces].find((w) => w.id === parsed.data.id);
    // An untouched example can be reloaded any time, so it is the only thing replaced silently.
    const hasDecisions = (target?.decisions?.length ?? 0) > 0;
    if (
      target &&
      (hasDecisions || !target.isExampleData) &&
      !window.confirm(
        hasDecisions
          ? 'Workspace ini sudah punya keputusan yang dikunci. Impor akan menimpanya. Lanjutkan?'
          : `Workspace "${target.title}" sudah ada dengan ID yang sama. Impor akan menimpanya. Lanjutkan?`
      )
    ) {
      return;
    }
    importWorkspaceData(parsed.data);
    setError(null);
    setSuccess(
      `Workspace "${parsed.data.title}" (${parsed.data.scenarios.length} jalur) berhasil dipulihkan.`
    );
    setRawInput('');
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setError(IMPORT_TOO_LARGE_MESSAGE);
      setSuccess(null);
      return;
    }
    const text = await file.text();
    handleImportText(text);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={() => setJsonModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ekspor dan Impor JSON Workspace Chronos"
        onClick={(e) => e.stopPropagation()}
        className="surface-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">
              Ekspor &amp; Impor Data Simulasi (JSON)
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Seluruh snapshot, jalur skenario, dan event Anda bersifat portabel tanpa ketergantungan server.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog JSON"
            onClick={() => setJsonModalOpen(false)}
            className="rounded-lg p-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--status-danger-bg)',
              borderColor: 'var(--status-danger)',
              color: 'var(--status-danger)',
            }}
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-3 rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--status-safe-bg)',
              borderColor: 'var(--status-safe)',
              color: 'var(--status-safe)',
            }}
          >
            {success}
          </div>
        )}

        {/* Export section */}
        <div
          className="mt-4 rounded-xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-recessed)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold">Ekspor Workspace Saat Ini</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Skema `{workspace.schemaVersion}` · {workspace.scenarios.length} jalur
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin JSON'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh .JSON</span>
              </button>
            </div>
          </div>
        </div>

        {/* Import section */}
        <div className="mt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="json-import-area" className="text-xs font-bold">
              Impor Workspace dari JSON
            </label>
            <label
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Upload className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <span>Pilih File .JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => void handleFileUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <textarea
            id="json-import-area"
            rows={5}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder='Tempel isi JSON workspace Chronos di sini, lalu klik "Muat JSON"...'
            className="font-mono-num w-full rounded-xl border p-3 text-xs"
            style={{
              backgroundColor: 'var(--bg-recessed)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setJsonModalOpen(false)}
              className="min-h-[36px] rounded-lg border px-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!rawInput.trim()}
              onClick={() => handleImportText(rawInput)}
              className="min-h-[36px] rounded-lg border px-4 text-xs font-bold disabled:opacity-40"
              style={{
                backgroundColor: 'var(--accent)',
                borderColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              Validasi &amp; Muat JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

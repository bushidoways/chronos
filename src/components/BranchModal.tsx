import { useEffect, useState, type FormEvent } from 'react';
import { ownStartMonth } from '../engine/branching';
import { useChronosStore } from '../store/useChronosStore';

interface BranchModalProps {
  open: boolean;
  mode: 'new' | 'fork';
  parentId: string | null;
  defaultForkMonth: number;
  onClose: () => void;
}

export function BranchModal({
  open,
  mode,
  parentId,
  defaultForkMonth,
  onClose,
}: BranchModalProps) {
  const { workspace, addScenario, forkScenarioAtMonth, updateScenarioMeta } =
    useChronosStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [forkMonth, setForkMonth] = useState(defaultForkMonth);

  const parent = parentId
    ? workspace.scenarios.find((s) => s.id === parentId)
    : null;
  // Months before the parent's own fork belong to the path it came from.
  const minForkMonth = parent ? ownStartMonth(parent) : 1;

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setForkMonth(Math.max(minForkMonth, defaultForkMonth));
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, defaultForkMonth, minForkMonth, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const previousActiveId = useChronosStore.getState().activeScenarioId;
    const safeForkMonth = Math.max(
      minForkMonth,
      Math.min(workspace.snapshot.horizonMonths, Math.round(forkMonth))
    );
    if (mode === 'fork' && parentId) {
      forkScenarioAtMonth(parentId, safeForkMonth);
    } else {
      addScenario();
    }

    const latestId = useChronosStore.getState().activeScenarioId;
    // Unchanged means no path was created; renaming would hit the path the user came from.
    if (latestId !== previousActiveId) {
      updateScenarioMeta(latestId, {
        name: cleanName,
        description:
          description.trim() ||
          (parent
            ? `Percabangan dari ${parent.name} pada bulan ke-${safeForkMonth}.`
            : 'Cabang skenario baru.'),
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: 'rgba(13, 14, 13, 0.55)',
        backdropFilter: 'blur(4px)',
      }}
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="branchModalTitle"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="surface-card max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 id="branchModalTitle" className="font-editorial text-2xl">
            {mode === 'fork' && parent
              ? `Fork dari ${parent.name}`
              : 'Cabang Timeline Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            Tutup
          </button>
        </div>

        <div>
          <label
            htmlFor="modalBranchName"
            className="mb-1 block text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            Nama Skenario
          </label>
          <input
            id="modalBranchName"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Misal: D: Freelance Sambil Kerja"
            className="field-minimal"
          />
        </div>

        <div>
          <label
            htmlFor="modalBranchDesc"
            className="mb-1 block text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            Catatan Asumsi (Opsional)
          </label>
          <input
            id="modalBranchDesc"
            type="text"
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ringkasan asumsi cabang ini"
            className="field-minimal"
          />
        </div>

        {mode === 'fork' && (
          <div>
            <label
              htmlFor="modalForkMonth"
              className="mb-1 block text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Titik Fork (Bulan ke-)
            </label>
            <input
              id="modalForkMonth"
              type="number"
              min={minForkMonth}
              max={workspace.snapshot.horizonMonths}
              value={forkMonth}
              onChange={(e) => setForkMonth(Number(e.target.value) || 1)}
              aria-describedby="modalForkHint"
              className="field-minimal font-mono-num"
            />
            <p id="modalForkHint" className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {forkMonth > 1
                ? `Bulan 1–${forkMonth - 1} ikut ${parent?.name ?? 'jalur induk'}. Perubahanmu berlaku mulai bulan ke-${forkMonth}.`
                : 'Perubahanmu berlaku sejak bulan ke-1.'}
            </p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border px-4 py-2 text-xs font-medium"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            Batal
          </button>
          <button
            type="submit"
            className="rounded-full px-4 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            Simpan Cabang
          </button>
        </div>
      </form>
    </div>
  );
}

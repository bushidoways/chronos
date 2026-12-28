import { useChronosStore } from '../store/useChronosStore';
import type { UnreadableWorkspace } from '../storage/db';

function titleOf(entry: UnreadableWorkspace): string {
  const { payload } = entry;
  if (payload && typeof payload === 'object' && 'title' in payload) {
    if (typeof payload.title === 'string' && payload.title.trim()) return payload.title;
  }
  return 'Tanpa judul';
}

/** Tells the user about stored data this version cannot open, instead of hiding it. */
export function UnreadableDataNotice() {
  const { unreadableWorkspaces, discardUnreadableWorkspace } = useChronosStore();
  if (unreadableWorkspaces.length === 0) return null;

  const handleDownload = (entry: UnreadableWorkspace) => {
    const blob = new Blob([JSON.stringify(entry.payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chronos-cadangan.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDiscard = (entry: UnreadableWorkspace) => {
    if (window.confirm(`Hapus permanen data "${titleOf(entry)}"? Unduh dulu kalau masih perlu.`)) {
      discardUnreadableWorkspace(entry.id);
    }
  };

  return (
    <section
      role="alert"
      aria-label="Data yang tidak bisa dibuka"
      className="mx-auto my-4 w-full max-w-[1520px] px-3.5 sm:px-6"
    >
      <div
        className="rounded-2xl px-4 py-3 text-xs"
        style={{
          backgroundColor: 'var(--status-warn-bg)',
          border: '1px solid var(--status-warn)',
          color: 'var(--text-primary)',
        }}
      >
        <p>
          <strong>Ada workspace yang tidak bisa dibuka.</strong> Datanya masih tersimpan di browser
          ini. Unduh, lalu impor lagi: pesan errornya menunjukkan bagian yang perlu dibetulkan.
        </p>
        <ul className="mt-2 grid gap-1.5">
          {unreadableWorkspaces.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{titleOf(entry)}</span>
              <button
                type="button"
                onClick={() => handleDownload(entry)}
                className="btn-tactile rounded-full border px-3 py-1 text-[11px]"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Unduh cadangan
              </button>
              <button
                type="button"
                onClick={() => handleDiscard(entry)}
                className="btn-tactile rounded-full px-3 py-1 text-[11px]"
                style={{ color: 'var(--status-danger)' }}
              >
                Hapus
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

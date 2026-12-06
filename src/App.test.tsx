import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { createCareerTransitionPreset } from './data/presets';
import { parseWorkspaceFromJson, serializeWorkspaceToJson } from './storage/db';
import { useChronosStore } from './store/useChronosStore';

async function renderApp() {
  render(<App />);
  await act(async () => {
    await Promise.resolve();
  });
}

describe('Chronos V0.1 Genesis Editorial Cockpit, Tutorial & Mobile Flows', () => {
  beforeEach(() => {
    localStorage.removeItem('chronos_tour_seen_v1');
    useChronosStore.getState().loadCareerPreset();
    useChronosStore.getState().setTheme('light');
    useChronosStore.getState().setSelectedMonth(3);
    useChronosStore.getState().setTrajectorySubTab('chart');
    useChronosStore.getState().closeTour(false);
    useChronosStore.setState({
      tourBannerDismissed: false,
      historyPast: [],
      historyFuture: [],
      quickStartOpen: false,
      reportModalOpen: false,
      toast: null,
    });
  });

  it('renders Alabaster cockpit with cascade ribbon, panoramic + mobile SVG maps, and deficit banner', async () => {
    await renderApp();

    expect(screen.getByText('Chronos')).toBeInTheDocument();
    expect(screen.getByText('V0.1 Genesis')).toBeInTheDocument();
    expect(screen.getByText(/FORECAST · BEST HORIZON/i)).toBeInTheDocument();
    expect(screen.getByText(/DEFICIT HONESTY/i)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Visualisasi percabangan timeline paralel/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Visualisasi ringkas percabangan timeline paralel/i })
    ).toBeInTheDocument();
  });

  it('runs the 6-step interactive OnboardingTour with live interactive demo actions', async () => {
    await renderApp();

    // Welcome banner is visible on first visit
    expect(screen.getByText(/Baru menggunakan Chronos/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Mulai Panduan Interaktif/i })
    );

    // Step 1: Kondisi Awal + Coba Gajian Tgl 25
    expect(
      await screen.findByText(/Atur Kondisi Nyata & Jadwal Uang Masuk/i)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Coba Gajian Tgl 25/i })
    );
    await waitFor(() => {
      expect(
        screen.getAllByText(/Pekerja · Gajian Tgl 25/i).length
      ).toBeGreaterThanOrEqual(1);
    });

    // Step 2 -> Step 5
    fireEvent.click(screen.getByRole('button', { name: /^Lanjut$/i }));
    expect(
      await screen.findByText(/Jelajahi Cabang Masa Depan & Pemindai Waktu/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lanjut$/i }));
    expect(
      await screen.findByText(/Kejujuran Defisit Tanpa Utang Tersembunyi/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lanjut$/i }));
    expect(
      await screen.findByText(/Audit Grafik, Komparasi, Ledger & Pita Seeded/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lanjut$/i }));
    expect(
      await screen.findByText(/Temukan Titik Impas \(Switching Point\)/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lanjut$/i }));
    expect(
      await screen.findByText(/Sisipkan Kejutan Hidup & Cabangkan Tanpa Merusak Induk/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Selesai$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Panduan Interaktif Chronos/i })
      ).not.toBeInTheDocument();
    });

    // Relaunch anytime via Panduan header button
    fireEvent.click(
      screen.getByRole('button', { name: /Buka panduan interaktif pengguna baru/i })
    );
    expect(
      await screen.findByText(/Atur Kondisi Nyata & Jadwal Uang Masuk/i)
    ).toBeInTheDocument();
  });

  it('toggles between Alabaster (light) and Obsidian (dark)', async () => {
    await renderApp();

    const toObsidian = screen.getByRole('button', {
      name: /Ubah ke tema gelap Obsidian/i,
    });
    fireEvent.click(toObsidian);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const toAlabaster = screen.getByRole('button', {
      name: /Ubah ke tema terang Alabaster/i,
    });
    fireEvent.click(toAlabaster);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('switches TrajectoryZone tabs (Grafik, Komparasi, Ledger, Sensitivitas) and applies 1-click Switching Point', async () => {
    await renderApp();

    expect(screen.getByText('Rp16.500.000')).toBeInTheDocument();
    expect(screen.getByText('Rp8.333.334/bln')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Komparasi' }));
    await waitFor(() => {
      expect(screen.getByText('Min. Saldo')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Ledger' }));
    await waitFor(() => {
      expect(screen.getByText('Intra-Bln Min')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ekspor CSV/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Sensitivitas' }));
    await waitFor(() => {
      expect(screen.getByText(/Sensitivitas variabel terhadap saldo akhir/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Uji Modal/i }));
    await waitFor(() => {
      expect(screen.queryByText(/DEFICIT HONESTY/i)).not.toBeInTheDocument();
    });
  });

  it('updates Konvensi Waktu payday day cleanly', async () => {
    await renderApp();

    const paydayInput = screen.getByLabelText(/Tanggal Gajian/i);
    fireEvent.change(paydayInput, { target: { value: '25' } });

    await waitFor(() => {
      expect(
        screen.getAllByText(/Pekerja · Gajian Tgl 25/i).length
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it('forks a branch via BranchModal and adds a new event via BranchInspector', async () => {
    await renderApp();

    const initialCount = useChronosStore.getState().workspace.scenarios.length;
    fireEvent.click(screen.getByRole('button', { name: /^Fork Cabang$/i }));

    const branchNameInput = await screen.findByLabelText(/Nama Skenario/i);
    fireEvent.change(branchNameInput, { target: { value: 'D: Cabang Uji' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Cabang/i }));

    await waitFor(() => {
      expect(useChronosStore.getState().workspace.scenarios.length).toBe(
        initialCount + 1
      );
      expect(screen.getAllByText('D: Cabang Uji').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.change(screen.getByLabelText(/Label Event/i), {
      target: { value: 'Bonus Audit' },
    });
    fireEvent.change(screen.getByLabelText(/Nominal/i), {
      target: { value: '4500000' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Tambahkan ke Timeline/i })
    );

    await waitFor(() => {
      expect(screen.getByText('Bonus Audit')).toBeInTheDocument();
    });
  });

  it('opens Command Palette with Ctrl+K and closes on Escape', async () => {
    await renderApp();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Palet Perintah Chronos/i })
      ).toBeInTheDocument();
    });

    fireEvent.keyDown(
      screen.getByRole('dialog', { name: /Palet Perintah Chronos/i }),
      { key: 'Escape' }
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Palet Perintah Chronos/i })
      ).not.toBeInTheDocument();
    });
  });

  it('validates JSON import/export cleanly', () => {
    const preset = createCareerTransitionPreset();
    const json = serializeWorkspaceToJson(preset);
    const valid = parseWorkspaceFromJson(json);
    expect(valid.ok).toBe(true);

    const badJson = parseWorkspaceFromJson('{ broken json');
    expect(badJson.ok).toBe(false);

    const wrongSchema = parseWorkspaceFromJson('{"foo":"bar"}');
    expect(wrongSchema.ok).toBe(false);
  });

  it('displays DecisionBriefingCard verdict and edits workspace title inline', async () => {
    await renderApp();

    expect(
      screen.getByText(/Bertahan, langsung resign untuk belajar penuh waktu/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Kesimpulan Cepat:/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Ubah judul dan pertanyaan simulasi/i })
    );
    const titleInp = await screen.findByLabelText(/Judul Simulasi/i);
    fireEvent.change(titleInp, { target: { value: 'Rencana Studi Lanjut' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Judul/i }));

    await waitFor(() => {
      expect(useChronosStore.getState().workspace.title).toBe('Rencana Studi Lanjut');
      expect(screen.getByRole('heading', { name: 'Rencana Studi Lanjut' })).toBeInTheDocument();
    });
  });

  it('runs QuickStartModal personalizer wizard and switches life scenario presets', async () => {
    await renderApp();

    fireEvent.click(screen.getByRole('button', { name: /Isi Data Saya & Contoh/i }));
    expect(
      await screen.findByRole('dialog', { name: /Sesuaikan dengan Kondisi Anda/i })
    ).toBeInTheDocument();

    // Switch to real-life scenario catalog and load UMKM preset
    fireEvent.click(screen.getByRole('tab', { name: /Pilih Studi Kasus Nyata/i }));
    expect(
      screen.getByText(/Rencana Buka Usaha \/ UMKM Pertama/i)
    ).toBeInTheDocument();
    const loadButtons = screen.getAllByRole('button', { name: /Muat Simulasi/i });
    fireEvent.click(loadButtons[1]);

    await waitFor(() => {
      expect(useChronosStore.getState().workspace.id).toBe('preset-small-business');
    });

    // Reopen wizard and create custom personal workspace
    fireEvent.click(screen.getByRole('button', { name: /Isi Data Saya & Contoh/i }));
    const customTitle = await screen.findByLabelText(/Judul Simulasi Anda/i);
    fireEvent.change(customTitle, { target: { value: 'Target Tabungan Pribadi' } });
    fireEvent.click(screen.getByRole('button', { name: /Buat 3 Jalur Simulasi Saya/i }));

    await waitFor(() => {
      expect(useChronosStore.getState().workspace.title).toBe('Target Tabungan Pribadi');
      expect(useChronosStore.getState().workspace.isExampleData).toBe(false);
    });
  });

  it('opens Executive ReportModal and closes on Escape', async () => {
    await renderApp();

    fireEvent.click(screen.getByRole('button', { name: /Laporan Ringkas \/ PDF/i }));
    const dialog = await screen.findByRole('dialog', {
      name: /Transisi Karier Data Analytics/i,
    });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/KESIMPULAN UTAMA/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText(/KESIMPULAN UTAMA/i)).not.toBeInTheDocument();
    });
  });

  it('supports Undo and Redo via buttons and keyboard shortcuts', async () => {
    await renderApp();

    const originalSavings = useChronosStore.getState().workspace.snapshot.initialSavings;
    fireEvent.change(screen.getByLabelText(/^Tabungan Awal$/i), {
      target: { value: '22000000' },
    });
    await waitFor(() => {
      expect(useChronosStore.getState().workspace.snapshot.initialSavings).toBe(22_000_000);
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Urungkan perubahan terakhir \(Undo\)/i })
    );
    await waitFor(() => {
      expect(useChronosStore.getState().workspace.snapshot.initialSavings).toBe(originalSavings);
    });

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => {
      expect(useChronosStore.getState().workspace.snapshot.initialSavings).toBe(22_000_000);
    });

    await act(async () => {
      await Promise.resolve();
    });
  });

  it('edits active branch profile inline and opens InfoTip explainer popovers', async () => {
    await renderApp();

    // InfoTip toggle and Escape dismiss
    fireEvent.click(screen.getByRole('button', { name: /Penjelasan Solvency Risk/i }));
    expect(
      await screen.findByRole('dialog', { name: /Deteksi Risiko Kekurangan Kas/i })
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Deteksi Risiko Kekurangan Kas/i })
      ).not.toBeInTheDocument();
    });

    // BranchInspector inline profile editor
    fireEvent.click(screen.getByRole('button', { name: /Ubah Jalur & Strategi/i }));
    const nameInput = await screen.findByLabelText(/Nama Jalur/i);
    fireEvent.change(nameInput, { target: { value: 'Jalur B: Resign Terencana' } });
    fireEvent.click(screen.getByRole('button', { name: /Selesai Ubah Jalur/i }));

    await waitFor(() => {
      expect(
        screen.getAllByText('Jalur B: Resign Terencana').length
      ).toBeGreaterThanOrEqual(1);
    });
  });
});

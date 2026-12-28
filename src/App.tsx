import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AnimatedTimelineSvg } from './components/AnimatedTimelineSvg';
import { BaseSnapshotRail } from './components/BaseSnapshotRail';
import { BranchInspector } from './components/BranchInspector';
import { BranchModal } from './components/BranchModal';
import { CascadeRibbon } from './components/CascadeRibbon';
import { CommandPalette } from './components/CommandPalette';
import { DecisionBriefingCard } from './components/DecisionBriefingCard';
import { HeaderBar } from './components/HeaderBar';
import { JsonTransferModal } from './components/JsonTransferModal';
import { OnboardingBanner, OnboardingTour } from './components/OnboardingTour';
import { QuickStartModal } from './components/QuickStartModal';
import { LockDecisionModal } from './components/LockDecisionModal';
import { ReportModal } from './components/ReportModal';
import { ToastRegion } from './components/ToastRegion';
import { TrajectoryZone } from './components/TrajectoryZone';
import { UnreadableDataNotice } from './components/UnreadableDataNotice';
import { formatIDR } from './engine/formatters';
import { useChronosStore } from './store/useChronosStore';

export function App() {
  const {
    initialize,
    workspace,
    simulations,
    selectedMonth,
    setSelectedMonth,
    setIsPlaying,
    undo,
    redo,
    tourActive,
  } = useChronosStore();

  const [branchModal, setBranchModal] = useState<{
    open: boolean;
    mode: 'new' | 'fork';
    parentId: string | null;
    defaultForkMonth: number;
  }>({
    open: false,
    mode: 'new',
    parentId: null,
    defaultForkMonth: 3,
  });

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === '[' || (e.shiftKey && e.key === 'ArrowLeft')) {
        e.preventDefault();
        setIsPlaying(false);
        setSelectedMonth(selectedMonth - 1);
      } else if (e.key === ']' || (e.shiftKey && e.key === 'ArrowRight')) {
        e.preventDefault();
        setIsPlaying(false);
        setSelectedMonth(selectedMonth + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMonth, setSelectedMonth, setIsPlaying, undo, redo]);

  const deficitScenarios = workspace.scenarios
    .map((s) => ({ scenario: s, sim: simulations[s.id] }))
    .filter((entry) => entry.sim?.hasAnyDeficit);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`flex min-h-dvh flex-col ${tourActive ? 'pb-64 sm:pb-16' : ''}`}
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <HeaderBar />

        <UnreadableDataNotice />

        <CascadeRibbon />

        <DecisionBriefingCard />

        <OnboardingBanner />

        <main className="safe-bottom-pad mx-auto grid w-full max-w-[1520px] flex-1 grid-cols-1 items-start gap-5 px-3.5 py-4 sm:px-6 sm:py-5 lg:grid-cols-12">
          {/* Left Rail: i. Base Snapshot & ii. Konvensi Genesis */}
          <BaseSnapshotRail />

          {/* Main Interactive Area */}
          <section className="min-w-0 space-y-5 lg:col-span-9">
            {/* Zone 1: Animated Parallel Timeline Map + Scrubber + Branch Cards */}
            <AnimatedTimelineSvg
              onOpenNewBranch={() =>
                setBranchModal({
                  open: true,
                  mode: 'new',
                  parentId: null,
                  defaultForkMonth: Math.max(1, selectedMonth),
                })
              }
              onOpenForkBranch={(parentId, month) =>
                setBranchModal({
                  open: true,
                  mode: 'fork',
                  parentId,
                  defaultForkMonth: month,
                })
              }
            />

            {/* Deficit Honesty Alert Banner */}
            {deficitScenarios.length > 0 && (
              <div
                data-tour-id="deficit-banner"
                role="alert"
                className="flex flex-col justify-between gap-2 rounded-2xl px-4 py-3 text-xs sm:flex-row sm:items-center"
                style={{
                  backgroundColor: 'var(--status-danger-bg)',
                  border: '1px solid var(--status-danger)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span
                    className="font-mono-num shrink-0 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--status-danger)' }}
                  >
                    DEFICIT HONESTY
                  </span>
                  <span>
                    {deficitScenarios
                      .map(
                        (d) =>
                          `${d.scenario.name} minus pada Bln ${d.sim.firstDeficitMonth} (puncak ${formatIDR(d.sim.lowestBalance)}, butuh tambahan modal ${formatIDR(Math.abs(d.sim.lowestBalance))})`
                      )
                      .join(' | ')}
                  </span>
                </div>
                <span
                  className="font-mono-num shrink-0 text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Tanpa asumsi utang otomatis
                </span>
              </div>
            )}

            {/* Zone 2: Trajectory Analysis & Switching Point Solver */}
            <TrajectoryZone />

            {/* Zone 3: Selected Branch Inspector & Event Forge */}
            <BranchInspector
              onOpenForkModal={(parentId, month) =>
                setBranchModal({
                  open: true,
                  mode: 'fork',
                  parentId,
                  defaultForkMonth: month,
                })
              }
            />
          </section>
        </main>

        <BranchModal
          open={branchModal.open}
          mode={branchModal.mode}
          parentId={branchModal.parentId}
          defaultForkMonth={branchModal.defaultForkMonth}
          onClose={() => setBranchModal((prev) => ({ ...prev, open: false }))}
        />

        <OnboardingTour />
        <CommandPalette />
        <JsonTransferModal />
        <QuickStartModal />
        <ReportModal />
        <LockDecisionModal />
        <ToastRegion />
      </div>
    </MotionConfig>
  );
}

export default App;

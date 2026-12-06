import { useMemo } from 'react';
import { createDefaultStressConfig, getEffectiveStressConfig } from '../engine/stress/defaults';
import { useStressTest } from '../hooks/useStressTest';
import { useChronosStore } from '../store/useChronosStore';
import { StressConfigEditor } from './StressConfigEditor';
import { StressResults } from './StressResults';

export function StressTestPanel() {
  const { workspace, theme, activeScenarioId, setStressConfig } = useChronosStore();
  const scenario =
    workspace.scenarios.find((s) => s.id === activeScenarioId) ?? workspace.scenarios[0];

  const config = useMemo(
    () => getEffectiveStressConfig(workspace, scenario),
    [workspace, scenario]
  );
  const input = useMemo(
    () => ({ snapshot: workspace.snapshot, scenarios: workspace.scenarios, config }),
    [workspace.snapshot, workspace.scenarios, config]
  );
  const { status, results, error } = useStressTest(input);

  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        Stress test menjalankan ribuan variasi asumsi dan event krisis dengan seed tiap jalur,
        lalu menghitung berapa persen yang kehabisan uang.
      </p>
      <StressConfigEditor
        config={config}
        snapshot={workspace.snapshot}
        onChange={(next) => setStressConfig({ ...next, userEdited: true })}
        onReset={() => setStressConfig(createDefaultStressConfig(workspace.snapshot, scenario))}
      />
      <StressResults
        results={results}
        scenarios={workspace.scenarios}
        activeScenarioId={scenario.id}
        status={status}
        error={error}
        horizonMonths={workspace.snapshot.horizonMonths}
        isDefaultAssumptions={!config.userEdited}
        theme={theme}
      />
    </div>
  );
}

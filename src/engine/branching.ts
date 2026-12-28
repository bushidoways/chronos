import type {
  ScenarioStrategy,
  TimelineEvent,
  TimelineScenario,
  TimelineSegment,
} from '../types/chronos';

/**
 * First month a path decides for itself. Earlier months replay the trunk copied from its
 * parent. Forks saved before trunks existed have none and keep running their own rules from
 * month 1, so their numbers do not change.
 */
export function ownStartMonth(scenario: TimelineScenario): number {
  return scenario.trunk ? (scenario.forkedAtMonth ?? 1) : 1;
}

function ownSegment(scenario: TimelineScenario): TimelineSegment {
  return {
    startMonth: ownStartMonth(scenario),
    strategy: scenario.strategy,
    events: scenario.events,
  };
}

/** The rules in force in `month`: exactly one segment applies to any month. */
export function segmentAt(scenario: TimelineScenario, month: number): TimelineSegment {
  if (scenario.trunk && month < ownStartMonth(scenario)) {
    for (let i = scenario.trunk.length - 1; i >= 0; i -= 1) {
      if (scenario.trunk[i].startMonth <= month) return scenario.trunk[i];
    }
  }
  return ownSegment(scenario);
}

/** Applies one change to the trunk and the path's own part, e.g. a shock that can hit any month. */
export function mapSegments(
  scenario: TimelineScenario,
  change: (segment: TimelineSegment) => { strategy?: ScenarioStrategy; events?: TimelineEvent[] }
): TimelineScenario {
  return {
    ...scenario,
    ...change(ownSegment(scenario)),
    ...(scenario.trunk
      ? { trunk: scenario.trunk.map((segment) => ({ ...segment, ...change(segment) })) }
      : {}),
  };
}

export function lastActiveMonth(event: TimelineEvent): number {
  return event.recurrence === 'once'
    ? event.startMonth
    : Math.max(event.startMonth, event.endMonth);
}

/** Everything `parent` does before `forkMonth`, with only the events that matter there. */
export function buildTrunk(parent: TimelineScenario, forkMonth: number): TimelineSegment[] {
  const segments = [...(parent.trunk ?? []), ownSegment(parent)].filter(
    (segment) => segment.startMonth < forkMonth
  );
  return segments.map((segment, i) => {
    const end = segments[i + 1]?.startMonth ?? forkMonth;
    return {
      ...segment,
      events: segment.events.filter(
        (event) => event.startMonth < end && lastActiveMonth(event) >= segment.startMonth
      ),
    };
  });
}

/**
 * The strategy that continues `parent` unchanged from `forkMonth`. Gap months count from the
 * month a path starts deciding for itself, so the part already served has to come off.
 */
export function continueStrategy(parent: TimelineScenario, forkMonth: number): ScenarioStrategy {
  const { strategy } = parent;
  if (strategy.incomePhaseMode !== 'gap_then_new') return { ...strategy };
  const remaining = strategy.gapMonths - (forkMonth - ownStartMonth(parent));
  return remaining > 0
    ? { ...strategy, gapMonths: remaining }
    : // The gap is over: a plain new salary, so stress-test gap delays cannot reopen it.
      {
        ...strategy,
        incomePhaseMode: 'transition_at_month',
        gapMonths: 0,
        transitionStartMonth: forkMonth,
      };
}

/**
 * Rebuilds every trunk from the current parent, so editing a parent also updates the shared
 * past of its forks. A fork whose parent was deleted keeps the last trunk it had.
 */
export function syncTrunks(scenarios: TimelineScenario[]): TimelineScenario[] {
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const done = new Map<string, TimelineScenario>();
  const visiting = new Set<string>();

  const sync = (scenario: TimelineScenario): TimelineScenario => {
    const ready = done.get(scenario.id);
    if (ready) return ready;
    // An imported file may contain a parent cycle; leave such trunks as they are.
    if (visiting.has(scenario.id)) return scenario;
    visiting.add(scenario.id);

    let result = scenario;
    const parent = scenario.parentId ? byId.get(scenario.parentId) : undefined;
    if (scenario.trunk && scenario.forkedAtMonth !== null && parent) {
      const syncedParent = sync(parent);
      if (!visiting.has(parent.id) && ownStartMonth(syncedParent) <= scenario.forkedAtMonth) {
        result = { ...scenario, trunk: buildTrunk(syncedParent, scenario.forkedAtMonth) };
      }
    }
    visiting.delete(scenario.id);
    done.set(scenario.id, result);
    return result;
  };

  return scenarios.map(sync);
}

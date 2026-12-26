
import type { ContextConfig, Observation, SessionSummary } from '../types.js';
import { activeContextStrings } from '../context-modes.js';
import { colors } from '../types.js';
import * as Agent from '../formatters/AgentFormatter.js';
import * as Human from '../formatters/HumanFormatter.js';

export function shouldShowSummary(
  config: ContextConfig,
  mostRecentSummary: SessionSummary | undefined,
  mostRecentObservation: Observation | undefined
): boolean {
  if (!config.showLastSummary || !mostRecentSummary) {
    return false;
  }

  const hasContent = !!(
    mostRecentSummary.investigated ||
    mostRecentSummary.learned ||
    mostRecentSummary.completed ||
    mostRecentSummary.next_steps ||
    mostRecentSummary.notes
  );

  if (!hasContent) {
    return false;
  }

  if (mostRecentObservation && mostRecentSummary.created_at_epoch < mostRecentObservation.created_at_epoch) {
    return false;
  }

  return true;
}

type SummaryField = 'investigated' | 'learned' | 'completed' | 'next_steps' | 'notes';

const DISPLAY_ORDER: SummaryField[] = ['investigated', 'learned', 'completed', 'next_steps', 'notes'];
const PRIORITY_ORDER: SummaryField[] = ['completed', 'next_steps', 'investigated', 'learned', 'notes'];

const HUMAN_LABELS: Record<SummaryField, string> = {
  investigated: 'Investigated', learned: 'Learned', completed: 'Completed',
  next_steps: 'Next Steps', notes: 'Notes',
};
const FIELD_COLORS: Record<SummaryField, string> = {
  investigated: colors.blue, learned: colors.yellow, completed: colors.green,
  next_steps: colors.magenta, notes: colors.cyan,
};
const TRUNCATION_MARKER = '…[truncated]';

function clipToBudget(value: string, budget: number): string {
  if (budget <= 0) return '';
  if (value.length <= budget) return value;
  if (budget <= TRUNCATION_MARKER.length + 1) return value.slice(0, budget);
  return value.slice(0, budget - TRUNCATION_MARKER.length).trimEnd() + TRUNCATION_MARKER;
}

export function renderSummaryFields(
  summary: SessionSummary,
  forHuman: boolean,
  maxChars: number = 0
): string[] {
  const values: Record<SummaryField, string | null> = {
    investigated: summary.investigated,
    learned: summary.learned,
    completed: summary.completed,
    next_steps: summary.next_steps,
    notes: summary.notes ?? null,
  };
  const present = DISPLAY_ORDER.filter((key) => Boolean(values[key]?.trim()));
  if (present.length === 0) return [];

  const strings = activeContextStrings();
  const agentLabels: Record<SummaryField, string> = {
    investigated: strings.investigated,
    learned: strings.learned,
    completed: strings.completed,
    next_steps: strings.nextSteps,
    notes: strings.notes,
  };
  const labels = forHuman ? HUMAN_LABELS : agentLabels;

  const budgets = new Map<SummaryField, number>();
  if (!forHuman && maxChars > 0) {
    const overhead = present.reduce((total, key) => total + `**${labels[key]}**: `.length + 1, 0);
    let remaining = Math.max(0, maxChars - overhead);
    for (const key of PRIORITY_ORDER) {
      const value = values[key];
      if (!present.includes(key) || !value) continue;
      const allocation = Math.min(value.length, remaining);
      budgets.set(key, allocation);
      remaining -= allocation;
    }
  }

  const output: string[] = [];
  for (const key of DISPLAY_ORDER) {
    const value = values[key];
    if (!value) continue;
    const budget = budgets.get(key);
    const rendered = budget === undefined ? value : clipToBudget(value, budget);
    if (!rendered) continue;
    if (forHuman) output.push(...Human.renderHumanSummaryField(HUMAN_LABELS[key], rendered, FIELD_COLORS[key]));
    else output.push(...Agent.renderAgentSummaryField(agentLabels[key], rendered));
  }

  return output;
}

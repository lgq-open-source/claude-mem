
import { SettingsDefaultsManager } from '../../shared/SettingsDefaultsManager.js';
import { paths } from '../../shared/paths.js';
import { ModeManager } from '../domain/ModeManager.js';
import { logger } from '../../utils/logger.js';
import type { ContextConfig } from './types.js';
import { parseContextCountValue } from '../../shared/context-count.js';

/** Reinforcement weight; anything non-numeric or negative means off. */
function parseReinforcementAlpha(raw: string | undefined): number {
  const alpha = Number(raw);
  return Number.isFinite(alpha) && alpha > 0 ? alpha : 0;
}

/**
 * Keep direct file/env settings finite without narrowing valid custom counts.
 * Anything else falls back to the default, with a warning that names it.
 */
function parseContextCount(key: string, raw: unknown, fallback: string): number {
  const count = parseContextCountValue(raw);
  if (count !== undefined) return count;
  if (raw !== undefined) {
    logger.warn('CONFIG', `${key} must be a whole number >= 0; using the default`, { value: raw, default: fallback });
  }
  return Number(fallback);
}

function parseCsvSetting(raw: string | undefined): string[] | null {
  const values = (raw ?? '').split(',').map(v => v.trim()).filter(v => v !== '');
  return values.length > 0 ? values : null;
}

/** 0 disables the cap; anything non-numeric falls back to the shipped value. */
function parseCharCap(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function parseDedupeMode(raw: string | undefined): 'off' | 'shadow' | 'on' {
  const value = (raw ?? '').trim().toLowerCase();
  return value === 'off' || value === 'on' ? value : 'shadow';
}

// Settings keep the ids of whatever mode was active when they were written, so
// after a CLAUDE_MEM_MODE switch they can name ids the active mode never emits
// and filter every observation out. Keep only the active mode's ids; if none
// survive (or nothing is configured), use the mode's full list.
function filterToActiveModeIds(settingKey: string, raw: string | undefined, modeIds: string[]): Set<string> {
  const configuredIds = parseCsvSetting(raw);
  if (!configuredIds) return new Set(modeIds);

  const validIds = configuredIds.filter(id => modeIds.includes(id));
  const discardedIds = configuredIds.filter(id => !modeIds.includes(id));
  if (discardedIds.length > 0) {
    logger.warn('CONFIG', `${settingKey} has ids not in the active mode; ignoring them`, {
      discardedIds: discardedIds.join(','),
      fallingBackToModeList: validIds.length === 0,
    });
  }
  return new Set(validIds.length > 0 ? validIds : modeIds);
}

export function loadContextConfig(): ContextConfig {
  const settingsPath = paths.settings();
  const settings = SettingsDefaultsManager.loadFromFile(settingsPath);

  const mode = ModeManager.getInstance().getActiveMode();
  // CLAUDE_MEM_CONTEXT_OBSERVATION_TYPES / _CONCEPTS are documented in
  // configuration.mdx and persisted by SettingsRoutes; they narrow the mode's
  // lists, never widen them. Empty keeps the mode-wide default.
  const observationTypes = filterToActiveModeIds(
    'CLAUDE_MEM_CONTEXT_OBSERVATION_TYPES',
    settings.CLAUDE_MEM_CONTEXT_OBSERVATION_TYPES,
    mode.observation_types.map(t => t.id)
  );
  const observationConcepts = filterToActiveModeIds(
    'CLAUDE_MEM_CONTEXT_OBSERVATION_CONCEPTS',
    settings.CLAUDE_MEM_CONTEXT_OBSERVATION_CONCEPTS,
    mode.observation_concepts.map(c => c.id)
  );

  const defaults = SettingsDefaultsManager.getAllDefaults();
  const count = (key: 'CLAUDE_MEM_CONTEXT_OBSERVATIONS' | 'CLAUDE_MEM_CONTEXT_FULL_COUNT' | 'CLAUDE_MEM_CONTEXT_SESSION_COUNT') =>
    parseContextCount(key, settings[key], defaults[key]);
  return {
    totalObservationCount: count('CLAUDE_MEM_CONTEXT_OBSERVATIONS'),
    observationCharBudget: parseCharCap(settings.CLAUDE_MEM_CONTEXT_OBSERVATION_CHAR_BUDGET, 4000),
    fullObservationCount: count('CLAUDE_MEM_CONTEXT_FULL_COUNT'),
    sessionCount: count('CLAUDE_MEM_CONTEXT_SESSION_COUNT'),
    showReadTokens: settings.CLAUDE_MEM_CONTEXT_SHOW_READ_TOKENS === 'true',
    showWorkTokens: settings.CLAUDE_MEM_CONTEXT_SHOW_WORK_TOKENS === 'true',
    observationTypes,
    observationConcepts,
    fullObservationField: settings.CLAUDE_MEM_CONTEXT_FULL_FIELD as 'narrative' | 'facts',
    showLastSummary: settings.CLAUDE_MEM_CONTEXT_SHOW_LAST_SUMMARY === 'true',
    summaryMaxChars: parseCharCap(settings.CLAUDE_MEM_CONTEXT_SUMMARY_MAX_CHARS, 1200),
    includeConceptless: settings.CLAUDE_MEM_CONTEXT_INCLUDE_CONCEPTLESS !== 'false',
    injectDedupe: parseDedupeMode(settings.CLAUDE_MEM_CONTEXT_INJECT_DEDUPE),
    injectionTaskCap: parseCharCap(settings.CLAUDE_MEM_CONTEXT_INJECT_TASK_CAP, 3),
    injectionTaskCapMode: parseDedupeMode(settings.CLAUDE_MEM_CONTEXT_INJECT_TASK_CAP_MODE),
    showLastMessage: settings.CLAUDE_MEM_CONTEXT_SHOW_LAST_MESSAGE === 'true',
    mainAgentOnly: settings.CLAUDE_MEM_CONTEXT_MAIN_AGENT_ONLY !== 'false',
    reinforcementAlpha: parseReinforcementAlpha(settings.CLAUDE_MEM_REINFORCE_ALPHA),
  };
}

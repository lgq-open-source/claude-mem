import { logger } from '../../utils/logger.js';
import type { Observation } from './types.js';

export type InjectionDedupeMode = 'off' | 'shadow' | 'on';

/** Titles shorter than this are too generic to cluster on. */
const MIN_TITLE_CHARS = 4;
/** Facts overlap that makes two observations the same piece of work. */
const FACTS_JACCARD_THRESHOLD = 0.6;

function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function factTokens(observation: Observation): Set<string> {
  let parsed: unknown;
  try {
    parsed = observation.facts ? JSON.parse(observation.facts) : [];
  } catch {
    parsed = [];
  }
  const facts = Array.isArray(parsed) ? parsed : [parsed];
  const tokens = new Set<string>();
  for (const fact of facts) {
    const normalized = normalize(String(fact ?? ''));
    if (normalized.length >= 2) tokens.add(normalized);
  }
  return tokens;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared++;
  return shared / (a.size + b.size - shared);
}

/**
 * Two SessionStart rows describe the same piece of work when their normalized
 * titles match or their facts overlap heavily. Identity, timestamps and ids are
 * deliberately excluded: a re-run of the same task is exactly what we fold.
 */
export function isSameInjectionCluster(a: Observation, b: Observation): boolean {
  const titleA = normalize(a.title ?? '');
  const titleB = normalize(b.title ?? '');
  if (titleA.length >= MIN_TITLE_CHARS && titleA === titleB) return true;
  return jaccard(factTokens(a), factTokens(b)) >= FACTS_JACCARD_THRESHOLD;
}

/**
 * Fold same-cluster observations for the SessionStart block. `observations`
 * arrive newest first, so the first row of a cluster is the one kept.
 *
 * `shadow` computes and logs the fold but returns the input untouched, which is
 * the shipped default: the cluster counts are reviewed before any row is lost.
 */
export function applyInjectionDedupe(
  observations: Observation[],
  mode: InjectionDedupeMode
): Observation[] {
  if (mode === 'off' || observations.length < 2) return observations;

  const kept: Observation[] = [];
  const dropped: Observation[] = [];
  for (const observation of observations) {
    if (kept.some((candidate) => isSameInjectionCluster(candidate, observation))) {
      dropped.push(observation);
    } else {
      kept.push(observation);
    }
  }

  if (dropped.length > 0) {
    logger.info('CONTEXT', mode === 'shadow' ? 'Injection dedupe shadow: would fold' : 'Injection dedupe folded', {
      input: observations.length,
      kept: kept.length,
      dropped: dropped.length,
      droppedIds: dropped.slice(0, 10).map((observation) => observation.id),
    });
  }
  return mode === 'on' ? kept : observations;
}

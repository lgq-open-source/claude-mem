import { logger } from '../../utils/logger.js';
import type { Observation } from './types.js';

export type TaskCapMode = 'off' | 'shadow' | 'on';

// Project task ids and recurring tool names. A row may carry several tags; it
// is over the cap when any one of them already reached the limit.
const TASK_TAG_PATTERNS: RegExp[] = [
  /\b[A-Z]-\d{3,}-[A-Z]\b/g,          // F-151-B
  /\b[A-Z]-\d{3,}\b/g,                 // F-146
  /\b[ABV]\d{2,3}(?:-\d{2})?\b/g,      // B69, A406, V031-01
  /\b(?:safe_exec|wb2api|openviking|hermes|opencode)\b/gi,
];

/** Task tags found in a title, de-duplicated and upper-cased. */
export function extractTaskTags(title: string): string[] {
  const tags = new Set<string>();
  for (const pattern of TASK_TAG_PATTERNS) {
    for (const match of title.matchAll(pattern)) tags.add(match[0].toUpperCase());
  }
  return [...tags];
}

/**
 * Keep at most `cap` rows per task tag in one SessionStart injection.
 *
 * Rows without a tag always stay: the cap must not punish a task that cannot
 * be recognised. `shadow` computes the same counts and logs the rows it would
 * drop, then returns the input untouched, which is the shipped default while
 * the first three days of counts are reviewed.
 */
export function applyInjectionTaskCap(
  observations: Observation[],
  cap: number,
  mode: TaskCapMode
): Observation[] {
  if (mode === 'off' || cap <= 0 || observations.length < 2) return observations;

  const counts = new Map<string, number>();
  const kept: Observation[] = [];
  const dropped: Observation[] = [];
  for (const observation of observations) {
    const tags = extractTaskTags(observation.title ?? '');
    const overCap = tags.find((tag) => (counts.get(tag) ?? 0) >= cap);
    if (overCap !== undefined) {
      dropped.push(observation);
      continue;
    }
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    kept.push(observation);
  }

  if (dropped.length > 0) {
    logger.info('CONTEXT', mode === 'shadow' ? 'Injection task cap shadow: would drop' : 'Injection task cap dropped', {
      input: observations.length,
      kept: kept.length,
      dropped: dropped.length,
      droppedIds: dropped.slice(0, 10).map((observation) => observation.id),
      cap,
      tags: [...counts.keys()].slice(0, 10),
    });
  }
  return mode === 'on' ? kept : observations;
}

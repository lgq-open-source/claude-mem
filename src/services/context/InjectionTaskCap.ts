import { logger } from '../../utils/logger.js';
import type { Observation } from './types.js';

export type TaskCapMode = 'off' | 'shadow' | 'on';

// Project task ids. A row may carry several tags; it is over the cap when any
// one of them already reached the limit. Tool and project names (safe_exec,
// wb2api, openviking, ...) are deliberately NOT tags: unrelated tasks mention
// them constantly, so grouping by them made different tasks share one quota.
const TASK_TAG_PATTERNS: RegExp[] = [
  /\b[A-Z]-\d{3,}-[A-Z]\b/g,          // F-151-B
  /\b[A-Z]-\d{3,}\b/g,                 // F-146
  /\b[ABV]\d{2,3}(?:-\d{2})?\b/g,      // B69, A406, V031-01
];

/** Task tags found in a title, de-duplicated and upper-cased. */
export function extractTaskTags(title: string): string[] {
  const tags = new Set<string>();
  for (const pattern of TASK_TAG_PATTERNS) {
    for (const match of title.matchAll(pattern)) tags.add(match[0].toUpperCase());
  }
  return [...tags];
}

// Conclusion and safety rows are what "do not miss project history" depends on.
// They always stay and do not consume a task's quota, so a decision recorded
// early in a long task cannot be evicted by later process rows.
const SAFETY_PATTERN =
  /\bSAFE_EXEC\b|\bsafe_exec\b|安全|权限|approval|denied|blocked|credential|secret|密钥|凭据/i;

export function isCapExempt(observation: Observation): boolean {
  if ((observation.type ?? '').toLowerCase() === 'decision') return true;
  const text = [
    observation.title,
    observation.subtitle,
    observation.narrative,
    observation.facts,
    observation.concepts,
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join('\n');
  return text.length > 0 && SAFETY_PATTERN.test(text);
}

/**
 * Keep at most `cap` rows per task tag in one SessionStart injection.
 *
 * Rows without a tag always stay: the cap must not punish a task that cannot
 * be recognised. Exempt rows (decisions and safety findings) always stay and
 * are not counted against the cap. `shadow` computes the same counts and logs
 * what it would drop, then returns the input untouched, which is the shipped
 * default while the counts are reviewed.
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
  let exempt = 0;
  for (const observation of observations) {
    if (isCapExempt(observation)) {
      exempt += 1;
      kept.push(observation);
      continue;
    }
    const tags = extractTaskTags(observation.title ?? '');
    const overCap = tags.find((tag) => (counts.get(tag) ?? 0) >= cap);
    if (overCap !== undefined) {
      dropped.push(observation);
      continue;
    }
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    kept.push(observation);
  }

  if (dropped.length > 0 || exempt > 0) {
    logger.info('CONTEXT', mode === 'shadow' ? 'Injection task cap shadow: would drop' : 'Injection task cap dropped', {
      input: observations.length,
      kept: kept.length,
      dropped: dropped.length,
      exempt,
      droppedIds: dropped.slice(0, 10).map((observation) => observation.id),
      cap,
      tags: [...counts.keys()].slice(0, 10),
    });
  }
  return mode === 'on' ? kept : observations;
}

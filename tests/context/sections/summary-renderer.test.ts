import { describe, it, expect } from 'bun:test';
import { shouldShowSummary, renderSummaryFields } from '../../../src/services/context/sections/SummaryRenderer.js';
import type { ContextConfig, Observation, SessionSummary } from '../../../src/services/context/types.js';

describe('shouldShowSummary', () => {
  it.each([
    ['same-batch timestamp', true, 5000, 5000, true, true],
    ['strictly newer observation', true, 5000, 6000, true, false],
    ['newer summary', true, 6000, 5000, true, true],
    ['no observation', true, 1735732800000, undefined, true, true],
    ['disabled', false, 1735732800000, undefined, true, false],
    ['empty summary', true, 1735732800000, undefined, false, false],
  ] as [string, boolean, number, number | undefined, boolean, boolean][])('%s', (_, showLastSummary, summaryEpoch, observationEpoch, content, expected) => {
    const summary = {
      created_at_epoch: summaryEpoch,
      request: 'Test request',
      investigated: content ? 'Investigated things' : null,
      learned: content ? 'Learned things' : null,
      completed: content ? 'Completed things' : null,
      next_steps: content ? 'Next steps' : null,
    } as SessionSummary;
    const observation = observationEpoch === undefined ? undefined : { created_at_epoch: observationEpoch } as Observation;
    expect(shouldShowSummary({ showLastSummary } as ContextConfig, summary, observation)).toBe(expected);
  });
});

describe('renderSummaryFields', () => {
  const summary = {
    investigated: 'I'.repeat(800),
    learned: 'L'.repeat(800),
    completed: 'C'.repeat(800),
    next_steps: 'N'.repeat(800),
    notes: 'O'.repeat(800),
  } as SessionSummary;

  it('keeps every field when no cap is set', () => {
    const text = renderSummaryFields(summary, false).join('\n');
    expect(text).toContain('**Completed**');
    expect(text).toContain('**Notes**');
    expect(text.length).toBeGreaterThan(4000);
  });

  it('fits the agent block to the cap and marks the cut', () => {
    const text = renderSummaryFields(summary, false, 1200).join('\n');
    expect(text.length).toBeLessThanOrEqual(1220);
    expect(text).toContain('…[truncated]');
  });

  it('protects completed and next steps before lower-priority fields', () => {
    const text = renderSummaryFields(summary, false, 1200).join('\n');
    expect(text).toContain('**Completed**: CCC');
    expect(text).toContain('**Next Steps**');
    expect(text).not.toContain('**Notes**');
  });

  it('leaves the human preview uncapped', () => {
    const text = renderSummaryFields(summary, true, 1200).join('\n');
    expect(text).toContain('Notes:');
    expect(text.length).toBeGreaterThan(4000);
  });
});

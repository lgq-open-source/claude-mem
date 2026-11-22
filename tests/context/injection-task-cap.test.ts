import { describe, it, expect } from 'bun:test';
import { applyInjectionTaskCap, extractTaskTags } from '../../src/services/context/InjectionTaskCap.js';
import type { Observation } from '../../src/services/context/types.js';

function observation(id: number, title: string): Observation {
  return {
    id,
    memory_session_id: `session-${id}`,
    type: 'discovery',
    title,
    subtitle: null,
    narrative: null,
    facts: null,
    concepts: null,
    files_read: null,
    files_modified: null,
    discovery_tokens: 0,
    created_at: '2026-11-20T00:00:00.000Z',
    created_at_epoch: 1000 - id,
  };
}

describe('extractTaskTags', () => {
  it.each([
    ['F-151-B B5 复核', ['F-151-B', 'F-151']],
    ['B69 提示词审阅', ['B69']],
    ['A406 决策与 V031-01 关版', ['A406', 'V031-01']],
    ['safe_exec git_status 模板', ['SAFE_EXEC']],
    ['普通记录，无任务号', []],
  ])('%s -> %j', (title, expected) => {
    expect(extractTaskTags(title).sort()).toEqual(expected.sort());
  });
});

describe('applyInjectionTaskCap', () => {
  const rows = [
    observation(1, 'F-151-B B5 复核 1'),
    observation(2, 'F-151-B B5 复核 2'),
    observation(3, 'F-151-B B5 复核 3'),
    observation(4, 'F-151-B B5 复核 4'),
    observation(5, 'Hermes 网关'),
  ];

  it('keeps every row in shadow mode', () => {
    expect(applyInjectionTaskCap(rows, 3, 'shadow')).toHaveLength(5);
  });

  it('keeps the newest three of one task in on mode', () => {
    const kept = applyInjectionTaskCap(rows, 3, 'on');
    expect(kept.map((row) => row.id)).toEqual([1, 2, 3, 5]);
  });

  it('never caps a row without a tag', () => {
    const untagged = Array.from({ length: 8 }, (_, index) => observation(index + 1, `普通记录 ${index}`));
    expect(applyInjectionTaskCap(untagged, 3, 'on')).toHaveLength(8);
  });

  it('does nothing when off', () => {
    expect(applyInjectionTaskCap(rows, 3, 'off')).toHaveLength(5);
  });
});

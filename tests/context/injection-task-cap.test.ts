import { describe, it, expect } from 'bun:test';
import {
  applyInjectionTaskCap,
  extractTaskTags,
  isCapExempt,
} from '../../src/services/context/InjectionTaskCap.js';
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
    ['safe_exec git_status 模板', []],
    ['wb2api 升级运维', []],
    ['普通记录，无任务号', []],
  ])('%s -> %j', (title, expected) => {
    expect(extractTaskTags(title).sort()).toEqual(expected.sort());
  });
});

describe('isCapExempt', () => {
  it('exempts decision rows', () => {
    expect(isCapExempt({ ...observation(1, '普通标题'), type: 'decision' })).toBe(true);
  });

  it('exempts safety rows by text', () => {
    expect(isCapExempt(observation(2, 'safe_exec 权限限制'))).toBe(true);
    expect(isCapExempt(observation(3, '凭据轮换结论'))).toBe(true);
  });

  it('does not exempt ordinary rows', () => {
    expect(isCapExempt(observation(4, 'F-151-B B5 复核'))).toBe(false);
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

  it('never drops decision rows', () => {
    const decisions = Array.from({ length: 5 }, (_, index) => ({
      ...observation(index + 1, `F-151-B 决策 ${index + 1}`),
      type: 'decision',
    }));
    expect(applyInjectionTaskCap(decisions, 3, 'on').map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('never drops safety rows', () => {
    const safetyRows = [
      observation(1, 'F-151-B 复核 1'),
      observation(2, 'F-151-B 复核 2'),
      observation(3, 'F-151-B 复核 3'),
      observation(4, 'F-151-B safe_exec 权限限制'),
      observation(5, 'F-151-B 复核 5'),
    ];
    expect(applyInjectionTaskCap(safetyRows, 3, 'on').map((row) => row.id)).toEqual([1, 2, 3, 4]);
  });

  it('does not let exempt rows consume the quota', () => {
    const mixed = [
      { ...observation(1, 'F-151-B 决策'), type: 'decision' },
      observation(2, 'F-151-B 复核 2'),
      observation(3, 'F-151-B 复核 3'),
      observation(4, 'F-151-B 复核 4'),
      observation(5, 'F-151-B 复核 5'),
    ];
    expect(applyInjectionTaskCap(mixed, 3, 'on').map((row) => row.id)).toEqual([1, 2, 3, 4]);
  });

  it('does not group unrelated rows by tool or project name', () => {
    const named = ['wb2api A', 'wb2api B', 'wb2api C', 'wb2api D'].map((title, index) =>
      observation(index + 1, title)
    );
    expect(applyInjectionTaskCap(named, 3, 'on')).toHaveLength(4);
  });
});

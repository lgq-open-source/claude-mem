import { describe, it, expect } from 'bun:test';
import { applyInjectionDedupe, isSameInjectionCluster } from '../../src/services/context/InjectionDeduper.js';
import type { Observation } from '../../src/services/context/types.js';

function observation(id: number, title: string, facts: string[]): Observation {
  return {
    id,
    memory_session_id: `session-${id}`,
    type: 'discovery',
    title,
    subtitle: null,
    narrative: `narrative ${id}`,
    facts: JSON.stringify(facts),
    concepts: '["how-it-works"]',
    files_read: null,
    files_modified: null,
    discovery_tokens: 0,
    created_at: '2026-11-20T00:00:00.000Z',
    created_at_epoch: 1000 - id,
  };
}

describe('isSameInjectionCluster', () => {
  it('matches the same normalized title', () => {
    expect(isSameInjectionCluster(
      observation(1, 'F-151-B B5 复核：3 MAJOR 已修', ['a', 'b']),
      observation(2, 'f-151-b b5 复核: 3 major 已修', ['c', 'd'])
    )).toBe(true);
  });

  it('matches heavily overlapping facts', () => {
    expect(isSameInjectionCluster(
      observation(1, 'safe_exec git_status 模板', ['git status exit 0', '模板只读', 'cwd 解析']),
      observation(2, 'safe_exec 探针', ['模板只读', 'cwd 解析', 'git status exit 0'])
    )).toBe(true);
  });

  it('keeps unrelated observations apart', () => {
    expect(isSameInjectionCluster(
      observation(1, 'safe_exec 模板', ['git status', '只读']),
      observation(2, 'Hermes 网关', ['7893 端口', '模型路由'])
    )).toBe(false);
  });
});

describe('applyInjectionDedupe', () => {
  const rows = [
    observation(1, 'safe_exec 模板', ['git status', '只读', 'cwd']),
    observation(2, 'safe_exec 探针', ['git status', '只读', 'cwd']),
    observation(3, 'Hermes 网关', ['端口', '路由']),
  ];

  it('keeps every row in shadow mode', () => {
    expect(applyInjectionDedupe(rows, 'shadow')).toHaveLength(3);
  });

  it('drops the older copy in on mode', () => {
    const kept = applyInjectionDedupe(rows, 'on');
    expect(kept.map((row) => row.id)).toEqual([1, 3]);
  });

  it('does nothing when off', () => {
    expect(applyInjectionDedupe(rows, 'off')).toHaveLength(3);
  });
});

import { describe, it, expect } from 'bun:test';
import { isSemanticQueryLongEnough, renderSemanticContext } from '../../src/shared/semantic-context.js';

describe('renderSemanticContext', () => {
  it('renders a header, then title, date and narrative per item', () => {
    expect(renderSemanticContext([
      { title: 'Retry limit raised', narrative: 'Raised it to five.', date: '2026-10-04' },
      { title: null, narrative: null, date: '' },
    ])).toBe([
      '## Relevant Past Work (semantic match)\n',
      '### Retry limit raised (2026-10-04)',
      'Raised it to five.',
      '',
      '### Observation ()',
      '',
    ].join('\n'));
  });

  it('is empty for no items', () => {
    expect(renderSemanticContext([])).toBe('');
  });
});

describe('isSemanticQueryLongEnough', () => {
  it.each([
    ['OpenViking 记忆质量 评测 标准', true],
    ['记忆质量 评测 标准 与 修正 方案 说明', true],
    ['Hermes 网关 故障 排查 记录 与 结论', true],
    ['doc-size gate 文档大小门禁', true],
    ['OpenViking 记忆质量', false],
    ['Hermes 网关', false],
    ['doc-size gate', false],
    ['', false],
  ])('%s -> %s', (query, expected) => {
    expect(isSemanticQueryLongEnough(query)).toBe(expected);
  });
});

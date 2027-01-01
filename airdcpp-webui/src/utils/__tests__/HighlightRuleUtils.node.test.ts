import { describe, expect, test, vi } from 'vitest';

import * as API from '@/types/api';

import { HighlightRuleChatResponse } from '@/tests/mocks/api/highlight-rules';
import {
  compileHighlightRule,
  compileHighlightRules,
  findRowHighlightRule,
  findTextHighlights,
  getHighlightRuleStyle,
} from '../HighlightRuleUtils';

const createRule = (rule: Partial<API.HighlightRule>): API.HighlightRule => ({
  ...HighlightRuleChatResponse,
  ...rule,
});

const getMatches = (text: string, ...rules: Partial<API.HighlightRule>[]) => {
  const { ranges, lineRule } = findTextHighlights(
    text,
    compileHighlightRules(rules.map(createRule)).chat,
  );

  return {
    matches: ranges.map(({ start, end, rule }) => [
      text.substring(start, end),
      rule.pattern,
    ]),
    line: lineRule?.pattern,
  };
};

describe('highlight rules', () => {
  test('should match plain text', () => {
    expect(getMatches('a.b A.B axb', { pattern: 'a.b' }).matches).toEqual([
      ['a.b', 'a.b'],
      ['A.B', 'a.b'],
    ]);
    expect(
      getMatches('a.b A.B', { pattern: 'a.b', case_sensitive: true }).matches,
    ).toHaveLength(1);
  });

  test('should match whole words', () => {
    const rule = { pattern: 'äiti', whole_word: true };
    expect(getMatches('äiti, Äiti äitiö', rule).matches).toHaveLength(2);

    // The alternatives must be grouped
    expect(
      getMatches('cats dog', { pattern: 'cat|dog', regex: true, whole_word: true })
        .matches,
    ).toEqual([['dog', 'cat|dog']]);

    // Valid only without the Unicode mode
    expect(
      getMatches('a-b xa-b', { pattern: 'a\\-b', regex: true, whole_word: true }).matches,
    ).toHaveLength(1);
  });

  test('should use the first matching rule', () => {
    expect(
      getMatches('some example text', { pattern: 'example text' }, { pattern: 'some ex' })
        .matches,
    ).toEqual([['example text', 'example text']]);

    // Sorted by position
    expect(
      getMatches('first second', { pattern: 'second' }, { pattern: 'first' }).matches,
    ).toEqual([
      ['first', 'first'],
      ['second', 'second'],
    ]);
  });

  test('should match whole lines', () => {
    const line = { pattern: 'text', whole_line: true };
    expect(getMatches('some text', { pattern: 'some' }, line)).toEqual({
      matches: [['some', 'some']],
      line: 'text',
    });
    expect(getMatches('some text', line, { pattern: 'some' })).toEqual({
      matches: [],
      line: 'text',
    });
  });

  test('should ignore unusable rules', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const invalid = createRule({ pattern: '(', regex: true });
    expect(() => compileHighlightRule(invalid)).toThrow();

    // Must not become valid because of the additions
    expect(() =>
      compileHighlightRule(
        createRule({ pattern: 'a)(b', regex: true, whole_word: true }),
      ),
    ).toThrow();

    expect(
      compileHighlightRules([
        invalid,
        createRule({ pattern: '' }),
        createRule({ enabled: false }),
      ]).chat,
    ).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();

    // Empty matches
    expect(getMatches('text', { pattern: 'x*', regex: true }).matches).toEqual([
      ['x', 'x*'],
    ]);
  });

  test('should find rules for rows', () => {
    const contexts = [API.HighlightRuleContextEnum.USER];
    const rules = compileHighlightRules([
      createRule({ pattern: 'missing', contexts }),
      createRule({ pattern: 'chat' }),
      createRule({ pattern: 'match', contexts }),
      createRule({ pattern: 'another', contexts }),
    ]).user;

    const source = {
      context: API.HighlightRuleContextEnum.USER,
      textGetter: (rowData: Array<string | undefined>) => rowData,
    };
    expect(
      findRowHighlightRule([undefined, 'another match'], source, rules)?.pattern,
    ).toEqual('match');
    expect(findRowHighlightRule(['chat'], source, rules)).toBeUndefined();
  });

  test('should create styles', () => {
    expect(
      getHighlightRuleStyle(
        createRule({ background_color: '#123456', underline: true, strikethrough: true }),
      ),
    ).toEqual({
      '--highlight-color': '#ff0000',
      '--highlight-background': '#123456',
      fontWeight: 'bold',
      textDecoration: 'underline line-through',
    });
  });
});

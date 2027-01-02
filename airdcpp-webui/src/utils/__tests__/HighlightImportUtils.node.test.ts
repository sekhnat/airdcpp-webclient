import { describe, expect, test } from 'vitest';

import { HighlightRuleChatResponse } from '@/tests/mocks/api/highlight-rules';

import { parseDesktopHighlightRules } from '../HighlightImportUtils';
import { compileHighlightRule, findTextHighlights } from '../HighlightRuleUtils';

type Attributes = Record<string, string | number>;

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const createFile = (
  ...rules: Attributes[]
) => `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
<DCPlusPlus>
	<Settings><PrivateID type="string">SECRET</PrivateID></Settings>
	<Highlights>
		${rules
      .map(
        (rule) =>
          `<Highlight ${Object.entries(rule)
            .map(([key, value]) => `${key}="${escapeXml(value.toString())}"`)
            .join(' ')}/>`,
      )
      .join('\n')}
	</Highlights>
	<Other><Highlight Match="wrong" Bold="1"/></Other>
</DCPlusPlus>`;

const convert = (rule: Attributes) => {
  const results = parseDesktopHighlightRules(
    createFile({ Bold: 1, HasFgColor: 1, ...rule }),
  );
  expect(results).toHaveLength(1);
  expect(results[0].pattern).toBe(rule.Match);
  return results[0];
};

// Returns the matching parts of the text
const getMatches = (rule: Attributes, text: string) => {
  const converted = convert(rule).rule!;
  return findTextHighlights(text, [compileHighlightRule(converted)]).ranges.map(
    ({ start, end }) => text.substring(start, end),
  );
};

describe('desktop highlight rules', () => {
  test('should convert all properties', () => {
    const [{ rule }] = parseDesktopHighlightRules(
      createFile({
        Context: 0,
        Match: 'a < b & "c"',
        Bold: 1,
        Italic: 1,
        Underline: 1,
        Strikeout: 1,
        CaseSensitive: 1,
        WholeLine: 1,
        WholeWord: 0,
        Popup: 1,
        Tab: 1,
        PlaySound: 1,
        FlashWindow: 1,
        MatchType: 1,
        HasFgColor: 1,
        HasBgColor: 1,
        // Blue and green
        FgColor: 0xff0102,
        BgColor: 0x00ff00,
        SoundFile: 'C:\\sound.wav',
        MatchColumn: 0,
      }),
    );

    expect(rule).toEqual({
      pattern: 'a < b & "c"',
      regex: false,
      case_sensitive: true,
      whole_word: false,
      whole_line: true,
      notify: true,
      sound: true,
      contexts: ['chat'],
      user_property: 'nick',
      color: '#0201ff',
      background_color: '#00ff00',
      bold: true,
      italic: true,
      underline: true,
      strikethrough: true,
      enabled: true,
    });
    expect(Object.keys(rule!).sort()).toEqual(
      Object.keys(HighlightRuleChatResponse).sort(),
    );
  });

  test('should use only the supported options in lists', () => {
    const { rule } = convert({
      Context: 1,
      Match: 'x',
      HasBgColor: 1,
      BgColor: 255,
      Italic: 1,
      Popup: 1,
      PlaySound: 1,
      WholeLine: 1,
      CaseSensitive: 1,
    });
    expect(rule).toMatchObject({
      contexts: ['user'],
      color: '#000000',
      background_color: null,
      bold: false,
      italic: false,
      notify: false,
      sound: false,
      whole_line: false,
      case_sensitive: false,
    });
  });

  // Words are separated by spaces
  const TEXT = 'word xword wordx xwordx WORD.';

  test.each([
    ['begins', { MatchType: 0 }, ['word', 'word', 'WORD']],
    ['contains', { MatchType: 1 }, ['word', 'word', 'word', 'word', 'WORD']],
    ['ends', { MatchType: 2 }, ['word', 'word']],
    ['equals', { MatchType: 3 }, ['word']],
    ['word', { WholeWord: 1 }, ['word', 'xword', 'wordx', 'xwordx', 'WORD.']],
    ['begins and word', { MatchType: 0, WholeWord: 1 }, ['word', 'wordx', 'WORD.']],
    ['ends and word', { MatchType: 2, WholeWord: 1 }, ['word', 'xword']],
    ['equals and word', { MatchType: 3, WholeWord: 1 }, ['word']],
    ['case', { CaseSensitive: 1, WholeWord: 1, MatchType: 0 }, ['word', 'wordx']],
  ])('should match text: %s', (_, rule, matches) => {
    expect(getMatches({ Match: 'word', ...rule }, TEXT)).toEqual(matches);
  });

  test('should escape text', () => {
    expect(getMatches({ Match: 'a.b (c)', MatchType: 3 }, 'axb (c) a.b (c)')).toEqual([
      'a.b (c)',
    ]);
  });

  test.each([
    ['a*.mp?', ['abc.mp3', 'A.MP4'], ['ba.mp3', 'abc.mp', 'abcxmp3']],
    ['one|two*', ['one', 'twofold'], ['ones', 'atwo', 'one|two*']],
    ['[a-c]x', ['ax', 'Cx'], ['dx', '[a-c]x', 'axx']],
    ['[!a-c]x', ['dx'], ['ax']],
    ['[]^\\]x', [']x', '^x', '\\x'], ['ax']],
    ['a+b (1)', ['a+b (1)'], ['aab 1']],
  ])('should match wildcards: %s', (pattern, matching, others) => {
    const rule = { Context: 2, Match: pattern };
    for (const text of matching) {
      expect(getMatches(rule, text)).toEqual([text]);
    }

    for (const text of others) {
      expect(getMatches(rule, text)).toEqual([]);
    }
  });

  test('should convert regular expressions', () => {
    expect(getMatches({ Match: '$Re:b+\\d' }, 'aBB1 b2')).toEqual(['BB1', 'b2']);
    expect(getMatches({ Match: '$Re:b+', CaseSensitive: 1 }, 'B bb')).toEqual(['bb']);
    expect(getMatches({ Context: 3, Match: '$Re:b' }, 'abc')).toEqual(['b']);

    // Presets of the desktop client
    expect(
      getMatches({ Match: '$Re:^\\[.*?\\] (\\*{3} Joins: .*)' }, '*** Joins: bob'),
    ).toEqual(['*** Joins: bob']);
    expect(
      getMatches(
        {
          Match:
            // eslint-disable-next-line max-len
            '$Re:((?<=\\s)|^)(?=\\S*[A-Z]\\S*)(([A-Z0-9]|\\w[A-Z0-9])[A-Za-z0-9-]*)(\\.|_|(-(?=\\S*\\d{4}\\S+)))(\\S+)-(\\w{2,})(?=(\\W)?\\s|$)',
          CaseSensitive: 1,
        },
        'see Some.Release.2026-GROUP now',
      ),
    ).toEqual(['Some.Release.2026-GROUP']);
  });

  test.each([
    [0, 'nick'],
    [3, 'description'],
    [7, 'ip'],
  ])('should convert the user list column %i', (MatchColumn, user_property) => {
    expect(convert({ Context: 1, Match: 'x', MatchColumn }).rule).toMatchObject({
      contexts: ['user'],
      user_property,
    });
  });

  test('should convert the format of old versions', () => {
    expect(convert({ Match: 'bob', IncludeNickList: 1 }).rule?.contexts).toEqual([
      'user',
    ]);
  });

  test.each([
    [{ Match: '' }, 'The pattern is empty'],
    [{ Match: '$Re:' }, 'The pattern is empty'],
    [{ Match: 'x', Context: 4 }, 'Unknown rule type'],
    [
      { Match: 'x', Context: 1, MatchColumn: 4 },
      'The column of the user list is not supported',
    ],
    [{ Match: '$ts$' }, 'Times and nicks of messages can not be highlighted'],
    [{ Match: '$users$' }, 'Times and nicks of messages can not be highlighted'],
    [{ Match: 'hi $mynick$' }, 'Times and nicks of messages can not be highlighted'],
    [{ Match: 'hi $MyNI$' }, 'Times and nicks of messages can not be highlighted'],
    [{ Match: '$Re:(' }, 'The regular expression is not supported by browsers'],
    [{ Match: '$Re:\\<a\\>' }, 'The regular expression is not supported by browsers'],
    [
      { Match: '$Re:[[:alpha:]]+' },
      'The regular expression is not supported by browsers',
    ],
    [{ Match: '[a', Context: 2 }, 'The pattern is invalid'],
    [{ Match: 'x'.repeat(501) }, 'The pattern is too long'],
    [
      { Match: 'x', Bold: 0, HasFgColor: 0, Tab: 1, FlashWindow: 1 },
      'The rule has no effects that could be imported',
    ],
    [
      { Match: 'x', Context: 3, HasFgColor: 0 },
      'The rule has no effects that could be imported',
    ],
  ])('should explain why %o is not supported', (rule, error) => {
    expect(convert(rule)).toMatchObject({ rule: null, error });
  });

  test('should allow escaped backslashes in expressions', () => {
    expect(getMatches({ Match: '$Re:a\\\\Ab' }, 'a\\Ab')).toEqual(['a\\Ab']);
  });

  test('should keep the order and handle files without rules', () => {
    const results = parseDesktopHighlightRules(
      createFile({ Match: 'b', Bold: 1 }, { Match: '$ts$' }, { Match: 'a', Bold: 1 }),
    );
    expect(results.map(({ pattern, rule }) => [pattern, !!rule])).toEqual([
      ['b', true],
      ['$ts$', false],
      ['a', true],
    ]);

    expect(parseDesktopHighlightRules('<DCPlusPlus/>')).toEqual([]);
    expect(parseDesktopHighlightRules(createFile())).toEqual([]);
  });

  test.each(['', 'text', '<DCPlusPlus>', '{"a": 1}'])(
    'should refuse invalid files: %s',
    (content) => {
      expect(() => parseDesktopHighlightRules(content)).toThrow(
        'The file is not a valid settings file',
      );
    },
  );

  test('should be fast with long messages', () => {
    const rule = convert({ Match: 'word', WholeWord: 1 }).rule!;
    const start = performance.now();
    findTextHighlights('wor'.repeat(20000), [compileHighlightRule(rule)]);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

import * as React from 'react';
import { escapeRegExp } from 'lodash';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const toRegExp = ({ pattern, regex, case_sensitive, whole_word }: API.HighlightRule) => {
  const source = regex ? pattern : escapeRegExp(pattern);
  const flags = case_sensitive ? 'g' : 'gi';
  const create = (wordChars: string, allFlags: string) =>
    new RegExp(
      whole_word ? `(?<!${wordChars})(?:${source})(?!${wordChars})` : source,
      allFlags,
    );

  try {
    return create('[\\p{L}\\p{N}_]', `${flags}u`);
  } catch {
    // Some expressions are valid only without the Unicode mode
    return create('\\w', flags);
  }
};

// Throws if the expression is invalid
export const compileHighlightRule = (
  rule: API.HighlightRule,
): UI.CompiledHighlightRule => {
  // Validate the expression without the additions
  if (rule.regex) {
    // eslint-disable-next-line no-new
    new RegExp(rule.pattern);
  }

  return { rule, regExp: toRegExp(rule) };
};

export const compileHighlightRules = (rules: API.HighlightRule[]) => {
  const ret: UI.HighlightRuleMap = {
    [API.HighlightRuleContextEnum.CHAT]: [],
    [API.HighlightRuleContextEnum.USER]: [],
    [API.HighlightRuleContextEnum.FILELIST]: [],
    [API.HighlightRuleContextEnum.SEARCH]: [],
  };

  for (const rule of rules) {
    if (!rule.enabled || !rule.pattern) {
      continue;
    }

    try {
      const compiledRule = compileHighlightRule(rule);
      for (const context of rule.contexts) {
        ret[context].push(compiledRule);
      }
    } catch (e) {
      // The daemon doesn't validate the expressions
      console.warn(`Invalid highlight rule ${rule.pattern}`, e);
    }
  }

  return ret;
};

const matches = (text: string, { regExp }: UI.CompiledHighlightRule) =>
  text.search(regExp) !== -1;

// Returns the first matching rule
export const findRowHighlightRule = <RowDataT>(
  rowData: RowDataT,
  { textGetter }: UI.RowHighlightSource<RowDataT>,
  rules: UI.CompiledHighlightRule[],
) => {
  return rules.find((compiledRule) =>
    textGetter(rowData, compiledRule.rule).some(
      (text) => !!text && matches(text, compiledRule),
    ),
  )?.rule;
};

// Find out whether any of the matching rules wants to show notifications
export const findMessageNotifications = (
  text: string,
  rules: UI.CompiledHighlightRule[],
) => {
  const matching = rules
    .filter(({ rule }) => rule.notify || rule.sound)
    .filter((compiledRule) => matches(text, compiledRule));

  return {
    notify: matching.some(({ rule }) => rule.notify),
    sound: matching.some(({ rule }) => rule.sound),
  };
};

interface TextHighlights {
  // The matching parts in the order of their position
  ranges: UI.HighlightRange[];

  // Rule for the other parts
  lineRule: API.HighlightRule | undefined;
}

// If there are several matching rules for the same text, the first one is used
export const findTextHighlights = (
  text: string,
  rules: UI.CompiledHighlightRule[],
): TextHighlights => {
  const ranges: UI.HighlightRange[] = [];
  let lineRule: API.HighlightRule | undefined;
  for (const compiledRule of rules) {
    const { rule, regExp } = compiledRule;
    if (rule.whole_line) {
      if (matches(text, compiledRule)) {
        // Nothing is left for the remaining rules
        lineRule = rule;
        break;
      }

      continue;
    }

    for (const match of text.matchAll(regExp)) {
      const start = match.index;
      const end = start + match[0].length;
      const isFree = ranges.every((range) => end <= range.start || start >= range.end);
      if (end > start && isFree) {
        ranges.push({ start, end, rule });
      }
    }
  }

  ranges.sort((a, b) => a.start - b.start);
  return { ranges, lineRule };
};

export const getHighlightRuleClassName = ({
  color,
  background_color,
}: API.HighlightRule) => {
  let ret = 'highlight-rule';
  if (color) {
    ret += ' colored';
  }

  if (background_color) {
    ret += ' background';
  }

  return ret;
};

export const getHighlightRuleStyle = ({
  color,
  background_color,
  bold,
  italic,
  underline,
  strikethrough,
}: API.HighlightRule): React.CSSProperties => {
  const ret: React.CSSProperties = {};

  // The colors are applied in the style sheet
  if (color) {
    Object.assign(ret, { '--highlight-color': color });
  }

  if (background_color) {
    Object.assign(ret, { '--highlight-background': background_color });
  }

  if (bold) {
    ret.fontWeight = 'bold';
  }

  if (italic) {
    ret.fontStyle = 'italic';
  }

  if (underline || strikethrough) {
    ret.textDecoration = [underline && 'underline', strikethrough && 'line-through']
      .filter(Boolean)
      .join(' ');
  }

  return ret;
};

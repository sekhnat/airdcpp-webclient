import { escapeRegExp } from 'lodash';

import * as API from '@/types/api';

import { compileHighlightRule } from './HighlightRuleUtils';

// Converts the highlight rules of the desktop client (DCPlusPlus.xml)

export interface ImportedHighlightRule {
  // Text of the original rule
  pattern: string;

  // Not available if the rule can't be converted
  rule: API.HighlightRule | null;

  // Reason why the rule can't be converted
  error: string | null;
}

const MAX_PATTERN_LENGTH = 500;
const REGEX_PREFIX = '$Re:';

// Order of the contexts in the desktop client
const Contexts = [
  API.HighlightRuleContextEnum.CHAT,
  API.HighlightRuleContextEnum.USER,
  API.HighlightRuleContextEnum.FILELIST,
  API.HighlightRuleContextEnum.SEARCH,
];

// Supported columns of the user list
const UserColumns: Record<number, API.HighlightRuleUserPropertyEnum> = {
  0: API.HighlightRuleUserPropertyEnum.NICK,
  3: API.HighlightRuleUserPropertyEnum.DESCRIPTION,
  7: API.HighlightRuleUserPropertyEnum.IP,
};

const enum MatchTypeEnum {
  BEGINS = 0,
  CONTAINS = 1,
  ENDS = 2,
  EQUALS = 3,
}

class ConvertError extends Error {}

// The colors are saved as 0x00BBGGRR
const convertColor = (value: number) =>
  `#${[value, value >> 8, value >> 16]
    .map((part) => (part & 0xff).toString(16).padStart(2, '0'))
    .join('')}`;

// These have a different meaning (or no meaning) in the browsers
const UNSUPPORTED_REGEX = /^(?:[^\\]|\\.)*?(?:\\[AZzQEGKXRClLU<>`']|\[\[[:.=])/;

const convertRegex = (source: string) => {
  // The chat messages don't include the time in the browser
  const ret = source.replace(/^\^\\\[\.\*\?\\\] ?/, '^');
  if (UNSUPPORTED_REGEX.test(ret)) {
    throw new ConvertError('The regular expression is not supported by browsers');
  }

  return ret;
};

const convertWildcard = (text: string) => {
  let ret = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '*') {
      ret += '.*';
    } else if (c === '?') {
      ret += '.';
    } else if (c === '[') {
      const negative = text[i + 1] === '!';
      const start = i + (negative ? 2 : 1);

      // The first character of the set may also be a bracket
      const end = text.indexOf(']', start + 1);
      if (end === -1) {
        throw new ConvertError('The pattern is invalid');
      }

      const set = text.substring(start, end).replace(/[\\\]^[]/g, '\\$&');
      ret += `[${negative ? '^' : ''}${set}]`;
      i = end;
    } else {
      ret += escapeRegExp(c);
    }
  }

  return ret;
};

// The whole text must match in lists, there can be several patterns
const convertWildcards = (pattern: string) => {
  const patterns = pattern.split('|').filter(Boolean).map(convertWildcard);
  return `^(?:${patterns.join('|')})$`;
};

type Converted = Pick<API.HighlightRule, 'pattern' | 'regex'>;

// Words are separated by spaces in the desktop client
const WORD_START = '(?<!\\S)';
const WORD_END = '(?!\\S)';

const convertChatText = (
  text: string,
  matchType: MatchTypeEnum,
  wholeWord: boolean,
): Converted => {
  if (matchType === MatchTypeEnum.CONTAINS && !wholeWord) {
    return { pattern: text, regex: false };
  }

  const fromStart =
    matchType === MatchTypeEnum.BEGINS || matchType === MatchTypeEnum.EQUALS;
  const toEnd = matchType === MatchTypeEnum.ENDS || matchType === MatchTypeEnum.EQUALS;

  let pattern = escapeRegExp(text);
  if (fromStart) {
    pattern = `${WORD_START}${pattern}`;
  } else if (wholeWord) {
    // Color the whole word that contains the text
    pattern = `${WORD_START}\\S*?${pattern}`;
  }

  if (toEnd) {
    pattern += WORD_END;
  } else if (wholeWord) {
    pattern += '\\S*';
  }

  return { pattern, regex: true };
};

const convertRule = (element: Element): API.HighlightRule => {
  const getText = (name: string) => element.getAttribute(name) ?? '';
  const getNumber = (name: string) => Number.parseInt(getText(name), 10) || 0;
  const getBool = (name: string) => getNumber(name) !== 0;

  const match = getText('Match');
  if (!match || match === REGEX_PREFIX) {
    throw new ConvertError('The pattern is empty');
  }

  // Format of old versions
  const context = getBool('IncludeNickList')
    ? API.HighlightRuleContextEnum.USER
    : Contexts[getNumber('Context')];
  if (!context) {
    throw new ConvertError('Unknown rule type');
  }

  const isChat = context === API.HighlightRuleContextEnum.CHAT;
  const isUser = context === API.HighlightRuleContextEnum.USER;
  const userProperty = isUser
    ? UserColumns[getNumber('MatchColumn')]
    : API.HighlightRuleUserPropertyEnum.NICK;
  if (!userProperty) {
    throw new ConvertError('The column of the user list is not supported');
  }

  if (
    isChat &&
    (match === '$ts$' || match === '$users$' || /\$my?ni(ck)?\$/i.test(match))
  ) {
    throw new ConvertError('Times and nicks of messages can not be highlighted');
  }

  const isRegex = match.startsWith(REGEX_PREFIX);
  let converted: Converted;
  if (isRegex) {
    converted = {
      pattern: convertRegex(match.substring(REGEX_PREFIX.length)),
      regex: true,
    };
  } else if (isChat) {
    const matchType = element.hasAttribute('MatchType')
      ? getNumber('MatchType')
      : MatchTypeEnum.CONTAINS;
    converted = convertChatText(match, matchType, getBool('WholeWord'));
  } else {
    converted = { pattern: convertWildcards(match), regex: true };
  }

  if (converted.pattern.length > MAX_PATTERN_LENGTH) {
    throw new ConvertError('The pattern is too long');
  }

  const rule: API.HighlightRule = {
    ...converted,
    case_sensitive: (isRegex || isChat) && getBool('CaseSensitive'),
    whole_word: false,
    whole_line: isChat && getBool('WholeLine'),
    notify: isChat && getBool('Popup'),
    sound: isChat && getBool('PlaySound'),
    contexts: [context],
    user_property: userProperty,
    color: getBool('HasFgColor') ? convertColor(getNumber('FgColor')) : null,

    // Only the color and background are used in lists
    background_color:
      getBool('HasBgColor') && !isUser ? convertColor(getNumber('BgColor')) : null,
    bold: isChat && getBool('Bold'),
    italic: isChat && getBool('Italic'),
    underline: isChat && getBool('Underline'),
    strikethrough: isChat && getBool('Strikeout'),
    enabled: true,
  };

  const {
    color,
    background_color,
    bold,
    italic,
    underline,
    strikethrough,
    notify,
    sound,
  } = rule;
  if (
    ![
      color,
      background_color,
      bold,
      italic,
      underline,
      strikethrough,
      notify,
      sound,
    ].some(Boolean)
  ) {
    throw new ConvertError('The rule has no effects that could be imported');
  }

  try {
    compileHighlightRule(rule);
  } catch {
    throw new ConvertError('The regular expression is not supported by browsers');
  }

  return rule;
};

// Throws if the file isn't valid
export const parseDesktopHighlightRules = (content: string): ImportedHighlightRule[] => {
  const document = new DOMParser().parseFromString(content, 'text/xml');
  if (document.getElementsByTagName('parsererror').length) {
    throw new Error('The file is not a valid settings file');
  }

  return Array.from(document.getElementsByTagName('Highlight'))
    .filter(({ parentElement }) => parentElement?.tagName === 'Highlights')
    .map((element) => {
      const pattern = element.getAttribute('Match') ?? '';
      try {
        return { pattern, rule: convertRule(element), error: null };
      } catch (e) {
        if (!(e instanceof ConvertError)) {
          throw e;
        }

        return { pattern, rule: null, error: e.message };
      }
    });
};

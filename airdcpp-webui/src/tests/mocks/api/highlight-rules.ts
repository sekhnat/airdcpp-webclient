import * as API from '@/types/api';

export const HighlightRuleChatResponse: API.HighlightRule = {
  pattern: 'example',
  regex: false,
  case_sensitive: false,
  whole_word: false,
  whole_line: false,
  notify: false,
  sound: false,
  contexts: [API.HighlightRuleContextEnum.CHAT],
  user_property: API.HighlightRuleUserPropertyEnum.NICK,
  color: '#ff0000',
  background_color: null,
  bold: true,
  italic: false,
  underline: false,
  strikethrough: false,
  enabled: true,
};

export const HighlightRuleUserResponse: API.HighlightRule = {
  ...HighlightRuleChatResponse,
  pattern: '^192\\.168\\.',
  regex: true,
  contexts: [API.HighlightRuleContextEnum.USER],
  user_property: API.HighlightRuleUserPropertyEnum.IP,
  color: '#0000ff',
  background_color: '#ffff00',
  bold: false,
};

export const HighlightRuleListResponse = [
  HighlightRuleChatResponse,
  HighlightRuleUserResponse,
];

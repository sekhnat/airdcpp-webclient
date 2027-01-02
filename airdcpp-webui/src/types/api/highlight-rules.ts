export const enum HighlightRuleContextEnum {
  CHAT = 'chat',
  USER = 'user',
  FILELIST = 'filelist',
  SEARCH = 'search',
}

export const enum HighlightRuleUserPropertyEnum {
  NICK = 'nick',
  DESCRIPTION = 'description',
  IP = 'ip',
}

export interface HighlightRule {
  pattern: string;
  regex: boolean;
  case_sensitive: boolean;
  whole_word: boolean;
  // Color the whole chat message instead of the matching text
  whole_line: boolean;
  // Notifications for matching chat messages
  notify: boolean;
  sound: boolean;
  contexts: HighlightRuleContextEnum[];
  // Property to match in user lists
  user_property: HighlightRuleUserPropertyEnum;

  // #rrggbb
  color: string | null;
  background_color: string | null;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;

  enabled: boolean;
}

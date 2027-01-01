import * as API from '@/types/api';

export interface CompiledHighlightRule {
  rule: API.HighlightRule;
  regExp: RegExp;
}

export type HighlightRuleMap = Record<
  API.HighlightRuleContextEnum,
  CompiledHighlightRule[]
>;

// Part of a text with the matching rule
export interface HighlightRange {
  start: number;
  end: number;
  rule: API.HighlightRule;
}

// Describes how to match table rows
export interface RowHighlightSource<RowDataT = any> {
  context: API.HighlightRuleContextEnum;
  textGetter: (
    rowData: RowDataT,
    rule: API.HighlightRule,
  ) => Array<string | null | undefined>;
}

import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  getHighlightRuleClassName,
  getHighlightRuleStyle,
} from '@/utils/HighlightRuleUtils';

import './highlight-rules.css';

interface HighlightRuleTextProps {
  rule: API.HighlightRule;
  children: React.ReactNode;
}

// Text with the style of a highlight rule
export const HighlightRuleText: React.FC<HighlightRuleTextProps> = ({
  rule,
  children,
}) => (
  <span className={getHighlightRuleClassName(rule)} style={getHighlightRuleStyle(rule)}>
    {children}
  </span>
);

// Applies the rules to a part of the text that starts from the given offset
export const formatHighlightRanges = (
  text: string,
  offset: number,
  ranges: UI.HighlightRange[],
  formatText: (text: string) => React.ReactNode,
): React.ReactNode[] => {
  const ret: React.ReactNode[] = [];
  let pos = 0;
  for (const range of ranges) {
    const start = Math.max(range.start - offset, pos);
    const end = Math.min(range.end - offset, text.length);
    if (end <= start) {
      continue;
    }

    if (start > pos) {
      ret.push(formatText(text.substring(pos, start)));
    }

    ret.push(
      <HighlightRuleText key={`rule-${offset + start}`} rule={range.rule}>
        {formatText(text.substring(start, end))}
      </HighlightRuleText>,
    );
    pos = end;
  }

  if (pos < text.length) {
    ret.push(formatText(text.substring(pos)));
  }

  return ret;
};

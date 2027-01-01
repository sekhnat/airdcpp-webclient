import { memo } from 'react';
import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { formatEmojis } from '@/utils/emojify/EmojiFormat';

import {
  HighlightBold,
  HighlightHashMagnet,
  HighlightUrlLink,
  HighlightTextLink,
} from './highlights';
import { formatMagnetCaption, parseMagnetLink } from '@/utils/MagnetUtils';
import { Formatter, useFormatter } from '@/context/FormatterContext';
import { useSessionStoreProperty } from '@/context/SessionStoreContext';
import { findTextHighlights } from '@/utils/HighlightRuleUtils';

import { formatHighlightRanges, HighlightRuleText } from './HighlightRuleText';

interface HighlightProps {
  user: UI.DownloadSource | undefined;
  menuProps: UI.MessageActionMenuData;
}

const getHighlightNode = (
  highlight: API.MessageHighlight,
  formatter: Formatter,
  { user, menuProps }: HighlightProps,
): React.ReactNode => {
  const { start, end } = highlight.position;
  const key = `${start}-${end}`;
  switch (highlight.type) {
    case API.MessageHighlightTypeEnum.BOLD:
    case API.MessageHighlightTypeEnum.USER:
      return <HighlightBold key={key} text={highlight.text} />;
    case API.MessageHighlightTypeEnum.LINK_TEXT:
      return (
        <HighlightTextLink
          key={key}
          highlightId={highlight.id}
          text={highlight.text}
          menuProps={menuProps}
          dupe={highlight.dupe}
        />
      );
    case API.MessageHighlightTypeEnum.LINK_URL: {
      const magnet = parseMagnetLink(highlight.text);
      if (!!magnet) {
        if (magnet.tth) {
          return (
            <HighlightHashMagnet
              key={key}
              dupe={highlight.dupe}
              contentType={highlight.content_type}
              user={user}
              highlightId={highlight.id}
              menuProps={menuProps}
              magnet={magnet}
            />
          );
        } else if (magnet.searchString) {
          // Text magnet
          return (
            <HighlightTextLink
              key={key}
              highlightId={highlight.id}
              text={formatMagnetCaption(magnet, formatter)}
              menuProps={menuProps}
              magnet={magnet}
              dupe={highlight.dupe}
            />
          );
        }
      }

      return <HighlightUrlLink key={key} text={highlight.text} />;
    }
    default: {
      return highlight.text;
    }
  }
};

interface HighlightedTextProps extends HighlightProps {
  text: string;
  highlights: API.MessageHighlight[];
  emojify?: boolean;

  // Apply the highlight rules of the user
  applyRules?: boolean;
}

const formatPlainText = (text: string, emojify: boolean | undefined) => {
  return emojify ? formatEmojis(text) : text;
};

const NO_RULES: UI.CompiledHighlightRule[] = [];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const formatHighlights = (
  { text: text16, highlights, emojify, ...other }: HighlightedTextProps,
  // t: UI.TranslateF,
  formatter: Formatter,
  ranges: UI.HighlightRange[],
) => {
  const formatText = (text: string) => formatPlainText(text, emojify);
  if (!highlights.length) {
    return formatHighlightRanges(text16, 0, ranges, formatText);
  }

  // Highlight positions received from the API are for UTF-8, while JS uses UTF-16
  // Convert the text to UTF-8 to avoid incorrect formatting results
  const text8 = encoder.encode(text16);

  let prevReplace = 0;
  let pos16 = 0; // Position of the previous replacement in the original text
  const elements: React.ReactNode[] = [];
  const pushText = (newStart: number) => {
    const text = decoder.decode(text8.subarray(prevReplace, newStart));
    elements.push(...formatHighlightRanges(text, pos16, ranges, formatText));
    pos16 += text.length;
  };

  // Links and other special parts are kept functional, use the rule for the whole item
  const pushHighlight = (highlight: API.MessageHighlight) => {
    const { start, end } = highlight.position;
    const end16 = pos16 + decoder.decode(text8.subarray(start, end)).length;
    const range = ranges.find(
      (curRange) => curRange.start < end16 && curRange.end > pos16,
    );

    const node = getHighlightNode(highlight, formatter, other);
    elements.push(
      !range ? (
        node
      ) : (
        <HighlightRuleText key={`${start}-${end}`} rule={range.rule}>
          {node}
        </HighlightRuleText>
      ),
    );
    pos16 = end16;
  };

  for (const highlight of highlights) {
    const { start, end } = highlight.position;

    pushText(start);
    pushHighlight(highlight);

    prevReplace = end;
  }

  if (prevReplace !== text8.length) {
    pushText(text8.length);
  }

  return elements;
};

export const HighlightedText: React.FC<HighlightedTextProps> = memo(
  function HighlightedText(props) {
    // const { t } = useTranslation();
    const formatter = useFormatter();
    const { applyRules, text } = props;
    const rules = useSessionStoreProperty(({ highlightRules }) =>
      applyRules ? highlightRules.compiledRules.chat : NO_RULES,
    );

    const { ranges, lineRule } = findTextHighlights(text, rules);
    const content = formatHighlights(props, formatter, ranges);
    return lineRule ? (
      <HighlightRuleText rule={lineRule}>{content}</HighlightRuleText>
    ) : (
      <>{content}</>
    );
  },
);

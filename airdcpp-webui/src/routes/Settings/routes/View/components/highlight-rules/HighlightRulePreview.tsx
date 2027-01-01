import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  formatHighlightRanges,
  HighlightRuleText,
} from '@/components/text/HighlightRuleText';
import { compileHighlightRule, findTextHighlights } from '@/utils/HighlightRuleUtils';

interface HighlightRulePreviewProps {
  rule: API.HighlightRule;
  moduleT: UI.ModuleTranslator;
}

const PREVIEW_ID = 'highlight-preview-text';

const HighlightRulePreview: React.FC<HighlightRulePreviewProps> = ({ rule, moduleT }) => {
  const { t, translate } = moduleT;
  const [customText, setCustomText] = React.useState<string | null>(null);

  // Use a text that matches by default
  const text =
    customText ??
    t('previewText', {
      defaultValue: 'This is a message with {{pattern}} in the text',
      replace: { pattern: rule.regex || !rule.pattern ? '...' : rule.pattern },
    });

  const formatPreview = () => {
    if (!rule.pattern) {
      return text;
    }

    try {
      const { ranges, lineRule } = findTextHighlights(text, [compileHighlightRule(rule)]);
      const content = formatHighlightRanges(text, 0, ranges, (part) => part);
      return lineRule ? (
        <HighlightRuleText rule={lineRule}>{content}</HighlightRuleText>
      ) : (
        content
      );
    } catch (e) {
      return <span style={{ color: '#db2828' }}>{(e as Error).message}</span>;
    }
  };

  return (
    <div className="ui segment highlight-preview">
      <div className="ui form">
        <div className="field">
          <label htmlFor={PREVIEW_ID}>{translate('Text for testing the rule')}</label>
          <input
            id={PREVIEW_ID}
            type="text"
            value={text}
            onChange={(evt) => setCustomText(evt.target.value)}
          />
        </div>
      </div>
      <div
        className="preview"
        data-testid="highlight-preview"
        style={{ marginTop: '10px', wordBreak: 'break-word' }}
      >
        {formatPreview()}
      </div>
    </div>
  );
};

export default HighlightRulePreview;

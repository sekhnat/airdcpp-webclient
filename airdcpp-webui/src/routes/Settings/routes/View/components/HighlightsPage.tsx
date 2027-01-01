import * as React from 'react';

import { SettingPageProps } from '@/routes/Settings/types';

import HighlightRuleList from './highlight-rules/HighlightRuleList';

const HighlightsPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <HighlightRuleList moduleT={moduleT} />
);

export default HighlightsPage;

import * as React from 'react';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';

import FilelistRuleList from './filelist-rules/FilelistRuleList';

const Entry = ['filelist_rules_enabled', 'filelist_rules_first_match'];

const FilelistRulesPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <div>
    <RemoteSettingForm keys={Entry} />
    <FilelistRuleList moduleT={moduleT} />
  </div>
);

export default FilelistRulesPage;

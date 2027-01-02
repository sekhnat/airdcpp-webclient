import * as React from 'react';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

import FilelistRuleList from './filelist-rules/FilelistRuleList';

const Entry = ['filelist_rules_enabled', 'filelist_rules_first_match'];

const CompareEntry = ['filelist_compare_skip_size'];

const Help = {
  filelist_compare_skip_size: '0 = show all directories',
};

const FilelistRulesPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <div>
    <RemoteSettingForm keys={Entry} />
    <FilelistRuleList moduleT={moduleT} />
    <RemoteSettingForm
      title={moduleT.translate('Comparing filelists')}
      keys={CompareEntry}
      onFieldSetting={getSettingFieldHandler(moduleT, { help: Help })}
    />
  </div>
);

export default FilelistRulesPage;

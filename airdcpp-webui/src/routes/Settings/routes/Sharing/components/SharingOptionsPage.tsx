import * as React from 'react';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

const Entry = [
  'share_hidden',
  'share_no_empty_dirs',
  'share_no_zero_byte',
  'share_no_temp_files',
  'share_follow_symlinks',
  'share_max_size',
];

const Skiplist = ['share_skiplist', 'share_skiplist_regex'];

const Help = {
  share_no_temp_files:
    'Files such as .tmp, .bak, .!ut and .dctmp. Applied when the share is refreshed.',
};

const SharingOptionsPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <div>
    <RemoteSettingForm
      keys={Entry}
      onFieldSetting={getSettingFieldHandler(moduleT, {
        help: Help,
      })}
    />
    <RemoteSettingForm title={moduleT.translate('Skiplist')} keys={Skiplist} />
  </div>
);

export default SharingOptionsPage;

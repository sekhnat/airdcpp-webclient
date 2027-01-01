import * as React from 'react';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';

const Entry = [
  'auto_search_interval',
  'auto_search_expire_days',
  'auto_search_remove_expired',
  'auto_search_number_delay',
  'auto_search_failed_group',
];

const AutoSearchPage: React.FC<SettingPageProps> = () => (
  <div>
    <RemoteSettingForm keys={Entry} />
  </div>
);

export default AutoSearchPage;

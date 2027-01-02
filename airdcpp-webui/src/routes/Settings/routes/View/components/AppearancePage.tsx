import * as React from 'react';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

const Entry = [
  'use_main_chat_notify',
  'show_joins',
  'format_release_names',
  'show_user_countries',
];

const Help = {
  show_user_countries:
    'The country is found out from the IP address by using a database that is downloaded from geoip.airdcpp.net',
};

const GeneralPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <div>
    <RemoteSettingForm
      keys={Entry}
      onFieldSetting={getSettingFieldHandler(moduleT, {
        help: Help,
      })}
    />
  </div>
);

export default GeneralPage;

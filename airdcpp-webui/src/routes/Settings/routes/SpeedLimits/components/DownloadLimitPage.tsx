import * as React from 'react';
import AutoValuePanel from '@/routes/Settings/routes/SpeedLimits/components/AutoValuePanel';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

const Auto = ['download_auto_limits', 'download_slots', 'download_max_start_speed'];

const Manual = [
  'download_highest_prio_slots',
  'max_running_bundles',
  'download_connections_second',
];

const Help = {
  download_connections_second:
    '0 = no limit. Hubs may disconnect you if the value is too high.',
};

const DownloadLimitPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const { translate } = moduleT;
  return (
    <div>
      <AutoValuePanel keys={Auto} type="download" />

      <RemoteSettingForm
        title={translate('Manually set')}
        keys={Manual}
        onFieldSetting={getSettingFieldHandler(moduleT, {
          help: Help,
        })}
      />
    </div>
  );
};

export default DownloadLimitPage;

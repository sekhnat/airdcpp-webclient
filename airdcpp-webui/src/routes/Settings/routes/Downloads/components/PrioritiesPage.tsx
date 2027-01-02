import * as React from 'react';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

import * as UI from '@/types/ui';

const Entry = [
  'prio_highest_size',
  'prio_high_size',
  'prio_normal_size',
  'prio_low_size',
  'prio_lowest_rest',
  'prio_auto_default',
];

const AutoPrioEntry = ['prio_auto_mode', 'prio_auto_interval', 'prio_auto_files'];

const HighPrioEntry = [
  'prio_high_files_to_highest',
  'prio_high_files',
  'prio_high_files_regex',
];

const Help = {
  prio_highest_size:
    'Size limits are only used for files that are added in the queue later (0 = disabled)',
  prio_lowest_rest: 'Auto priority is not used for the files if this is enabled',
  prio_auto_files: 'Files in directory bundles that are using auto priority',
};

// Automatic priorities are not calculated
const autoPrioDisabled = ({ prio_auto_mode }: Partial<UI.FormValueMap>) =>
  !prio_auto_mode;

const PrioritiesPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const { translate } = moduleT;
  const onFieldSetting = getSettingFieldHandler(moduleT, {
    help: Help,
    disabled: {
      prio_auto_interval: autoPrioDisabled,
      prio_auto_files: autoPrioDisabled,
    },
  });

  return (
    <div>
      <RemoteSettingForm
        title={translate('File priorities')}
        keys={Entry}
        onFieldSetting={onFieldSetting}
      />
      <RemoteSettingForm
        title={translate('Auto priority')}
        keys={AutoPrioEntry}
        onFieldSetting={onFieldSetting}
      />
      <RemoteSettingForm title={translate('High priority files')} keys={HighPrioEntry} />
    </div>
  );
};

export default PrioritiesPage;

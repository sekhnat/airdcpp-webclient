import * as React from 'react';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';

const Entry = ['slow_disconnect_default'];

const DisconnectEntry = [
  'slow_disconnect_speed',
  'slow_disconnect_time',
  'slow_disconnect_min_file_size',
  'slow_disconnect_min_bundle_speed',
  'slow_disconnect_min_sources',
];

const RemoveEntry = ['slow_remove_speed', 'slow_remove_mode'];

const Help = {
  slow_disconnect_default:
    'The default value for new bundles. It can be changed for each bundle from the menu of the queue.',
  slow_disconnect_min_file_size: '0 = all files',
  slow_disconnect_min_bundle_speed: '0 = always',
  slow_remove_speed:
    'Slower sources are removed from the queue instead of only being disconnected (0 = never remove)',
};

const SlowSourcesPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const { t, translate } = moduleT;
  const onFieldSetting = getSettingFieldHandler(moduleT, {
    help: Help,
    disabled: {
      slow_remove_mode: ({ slow_remove_speed }) => !slow_remove_speed,
    },
  });

  return (
    <div>
      <Message
        description={t(
          'slowSourcesNote',
          `Downloads are disconnected only if they meet all the conditions below and there are \
at least two online users having files of the bundle. This allows downloading the files \
from faster users.`,
        )}
        icon={IconConstants.INFO}
      />
      <RemoteSettingForm keys={Entry} onFieldSetting={onFieldSetting} />
      <RemoteSettingForm
        title={translate('Disconnecting')}
        keys={DisconnectEntry}
        onFieldSetting={onFieldSetting}
      />
      <RemoteSettingForm
        title={translate('Removing')}
        keys={RemoveEntry}
        onFieldSetting={onFieldSetting}
      />
    </div>
  );
};

export default SlowSourcesPage;

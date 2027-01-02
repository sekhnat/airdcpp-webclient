import * as React from 'react';

import ExternalLink from '@/components/ExternalLink';
import LinkConstants from '@/constants/LinkConstants';
import Message from '@/components/semantic/Message';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';

import FavoriteDirectoryTable from '@/routes/Settings/routes/Downloads/components/FavoriteDirectoryTable';
import LayoutHeader from '@/components/semantic/LayoutHeader';
import { SettingPageProps } from '@/routes/Settings/types';
import { getSettingFieldHandler } from '@/routes/Settings/utils/SettingFieldUtils';
import IconConstants from '@/constants/IconConstants';

const Entry = ['download_directory', 'download_path_remote_date'];

const Help = {
  download_path_remote_date:
    'The current time is used if this is disabled or if the date is not known',
};

const LocationsPage: React.FC<SettingPageProps> = ({ moduleT }) => (
  <div>
    <RemoteSettingForm
      keys={Entry}
      onFieldSetting={getSettingFieldHandler(moduleT, {
        help: Help,
      })}
    />

    <Message
      description={
        <ExternalLink url={LinkConstants.VARIABLE_HELP_URL}>
          {moduleT.translate('Available path variables')}
        </ExternalLink>
      }
      icon={IconConstants.INFO}
    />

    <div className="ui segment setting-form">
      <LayoutHeader
        title={moduleT.translate('Favorite download directories')}
        icon={IconConstants.FOLDER}
        size="normal"
      />
      <FavoriteDirectoryTable moduleT={moduleT} />
    </div>
  </div>
);

export default LocationsPage;

import * as React from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  ShareRootActionModule,
  ShareRootCreateAction,
} from '@/actions/ui/share/ShareRootActions';
import ActionButton from '@/components/ActionButton';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import ShareRootConstants from '@/constants/ShareRootConstants';
import { useSession } from '@/context/AppStoreContext';
import { useFormatter } from '@/context/FormatterContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';
import DetectPanel from '@/routes/Settings/routes/Connectivity/components/DetectPanel';
import { UserFieldOptionGetter } from '@/routes/Settings/routes/Profile/components/UserPage';
import SpeedPage from '@/routes/Settings/routes/SpeedLimits/components/SpeedPage';
import ShareDirectoryDialog from '@/routes/Share/components/ShareDirectoryDialog';
import { hasAccess } from '@/utils/AuthUtils';
import { getModuleT } from '@/utils/TranslationUtils';

export interface SetupStepProps {
  setupT: UI.ModuleTranslator;
}

// Use the translations of the setting pages
const useSettingT = (...ids: string[]) => {
  const { t } = useTranslation();
  return React.useMemo(() => getModuleT(t, [UI.Modules.SETTINGS, ...ids]), [t]);
};

const UserEntry = ['language_file', 'nick', 'description'];
const ProfileEntry = ['setting_profile'];
const ConnectivityEntry = ['connection_auto_v4', 'connection_auto_v6'];
const LocationEntry = ['download_directory'];

const UserStep: React.FC<SetupStepProps> = () => {
  const userT = useSettingT('profile', 'user');
  return (
    <RemoteSettingForm keys={UserEntry} onFieldSetting={UserFieldOptionGetter(userT)} />
  );
};

const ProfileStep: React.FC<SetupStepProps> = () => {
  const userT = useSettingT('profile', 'user');
  return (
    <RemoteSettingForm
      keys={ProfileEntry}
      onFieldSetting={UserFieldOptionGetter(userT)}
    />
  );
};

const SpeedStep: React.FC<SetupStepProps> = () => {
  const settingsT = useSettingT();
  const speedT = useSettingT('speedLimits', 'speed');
  return <SpeedPage settingsT={settingsT} moduleT={speedT} />;
};

const ConnectivityStep: React.FC<SetupStepProps> = ({ setupT }) => {
  const detectionT = useSettingT('connectivity', 'detection');
  return (
    <>
      <p>
        {setupT.t(
          'connectivityHelp',
          'Other users can connect to you only if the ports are open. Keep the automatic \
detection enabled unless you have problems with it.',
        )}
      </p>
      <RemoteSettingForm keys={ConnectivityEntry} />
      <DetectPanel moduleT={detectionT} />
      <p>
        <Link to="/settings/connectivity/v4">
          {setupT.translate('Configure the connectivity manually')}
        </Link>
      </p>
    </>
  );
};

interface SharedDirectoriesDataProps extends DataProviderDecoratorChildProps {
  roots: API.ShareRootEntry[];
}

const SharedDirectories = DataProviderDecorator<
  SetupStepProps,
  SharedDirectoriesDataProps
>(
  ({ roots, setupT }) => {
    const { formatSize } = useFormatter();
    return roots.length ? (
      <ul className="shared-directories">
        {roots.map(({ id, path, size }) => (
          <li key={id}>
            {path} <span className="size">{formatSize(size)}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p>{setupT.translate('Nothing is shared yet')}</p>
    );
  },
  {
    urls: {
      roots: ShareRootConstants.ROOTS_URL,
    },
    onSocketConnected: (addSocketListener, { refetchData }) => {
      const { MODULE_URL, CREATED, UPDATED, REMOVED } = ShareRootConstants;
      for (const event of [CREATED, UPDATED, REMOVED]) {
        addSocketListener(MODULE_URL, event, () => refetchData());
      }
    },
  },
);

const FilesStep: React.FC<SetupStepProps> = ({ setupT }) => {
  const { t } = useTranslation();
  const session = useSession();
  return (
    <>
      <RemoteSettingForm keys={LocationEntry} />
      {hasAccess(session, API.AccessEnum.SHARE_EDIT) && (
        <>
          <div className="ui header">{setupT.translate('Shared directories')}</div>
          <p>
            {setupT.t(
              'shareHelp',
              'Many hubs require that you share something. Share only directories whose whole \
content may be downloaded by other users.',
            )}
          </p>
          <SharedDirectories setupT={setupT} />
          <ActionButton
            action={ShareRootCreateAction}
            moduleData={ShareRootActionModule}
          />
          <ShareDirectoryDialog shareT={getModuleT(t, UI.Modules.SHARE)} />
        </>
      )}
    </>
  );
};

const FinishStep: React.FC<SetupStepProps> = ({ setupT }) => {
  const { translate } = setupT;
  return (
    <Message
      icon={IconConstants.SUCCESS}
      title={translate('Setup is finished')}
      description={
        <div>
          <ul>
            <li>
              <Link to="/public-hubs">{translate('Find hubs to connect to')}</Link>
            </li>
            <li>
              <Link to="/settings">{translate('View all settings')}</Link>
            </li>
          </ul>
        </div>
      }
    />
  );
};

export interface SetupStep {
  id: string;
  title: string;
  component: React.ComponentType<SetupStepProps>;
}

export const SetupSteps: SetupStep[] = [
  { id: 'user', title: 'User', component: UserStep },
  { id: 'profile', title: 'Profile', component: ProfileStep },
  { id: 'speed', title: 'Connection speed', component: SpeedStep },
  { id: 'connectivity', title: 'Connectivity', component: ConnectivityStep },
  { id: 'files', title: 'Files', component: FilesStep },
  { id: 'finish', title: 'Finish', component: FinishStep },
];

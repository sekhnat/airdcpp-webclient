import * as React from 'react';

import RemoteSettingForm from '@/routes/Settings/components/RemoteSettingForm';

import * as API from '@/types/api';

import { SettingPageProps } from '@/routes/Settings/types';
import { useSession } from '@/context/AppStoreContext';
import { hasAccess } from '@/utils/AuthUtils';

import UserCommandList from './user-commands/UserCommandList';

const Entry = ['accept_hub_user_commands'];

const HubCommandsPage: React.FC<SettingPageProps> = ({ moduleT }) => {
  const session = useSession();
  return (
    <div>
      <RemoteSettingForm keys={Entry} />
      {hasAccess(session, API.AccessEnum.USER_COMMANDS_EDIT) && (
        <UserCommandList moduleT={moduleT} />
      )}
    </div>
  );
};

export default HubCommandsPage;

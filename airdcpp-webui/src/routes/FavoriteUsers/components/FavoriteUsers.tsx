import * as React from 'react';

import { Column } from 'fixed-data-table-2';
import { useTranslation } from 'react-i18next';

import FavoriteUserStore from '@/stores/views/FavoriteUserStore';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { FavoriteUserActionMenu } from '@/actions/ui/favorite-user';
import { TableActionMenu, TableUserMenu } from '@/components/action-menu';
import Message from '@/components/semantic/Message';
import { ActionMenuCell, CheckboxCell, DateCell } from '@/components/table/Cell';
import { RowWrapperCellChildProps } from '@/components/table/RowWrapperCell';
import VirtualTable from '@/components/table/VirtualTable';
import IconConstants from '@/constants/IconConstants';
import MenuConstants from '@/constants/MenuConstants';
import { useSession } from '@/context/AppStoreContext';
import { useSocket } from '@/context/SocketContext';
import { updateFavoriteUser } from '@/services/api/FavoriteUserApi';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';
import { hasAccess } from '@/utils/AuthUtils';
import { getModuleT, translate } from '@/utils/TranslationUtils';

const UserCell: React.FC<RowWrapperCellChildProps<API.HintedUser, API.FavoriteUser>> = ({
  cellData,
  rowDataGetter,
}) => (
  <TableUserMenu
    user={cellData!}
    userIcon={true}
    remoteMenuId={MenuConstants.HINTED_USER}
  >
    <TableActionMenu actions={FavoriteUserActionMenu} itemData={rowDataGetter!} />
  </TableUserMenu>
);

const LastSeenCell: React.FC<RowWrapperCellChildProps<number, API.FavoriteUser>> = ({
  rowDataGetter,
  cellData,
  width,
  t,
}) => {
  if (!rowDataGetter!().user.flags.includes('offline')) {
    return (
      <span className="plain cell">
        {translate('Online', t!, UI.Modules.FAVORITE_USERS)}
      </span>
    );
  }

  // Not known for users who were added when they were offline
  return !cellData ? null : <DateCell cellData={cellData} width={width} />;
};

const FavoriteUsers: React.FC = () => {
  const { t } = useTranslation();
  const socket = useSocket();
  const session = useSession();

  const { translate } = getModuleT(t, UI.Modules.FAVORITE_USERS);
  const editAccess = hasAccess(session, API.AccessEnum.SETTINGS_EDIT);

  const renderToggle = (property: 'auto_grant_slot' | 'ignore_speed_limit') => {
    const onChange = (checked: boolean, rowData: API.FavoriteUser) => {
      runBackgroundSocketAction(
        () => updateFavoriteUser(rowData, { [property]: checked }, socket),
        t,
      );
    };

    return <CheckboxCell onChange={onChange} type="toggle" disabled={!editAccess} />;
  };

  const emptyRowsNodeGetter = () => (
    <Message
      title={translate('No favorite users')}
      description={translate('Users can be added in favorites from the user menus')}
      icon={IconConstants.FAVORITE_USERS}
    />
  );

  return (
    <VirtualTable
      store={FavoriteUserStore}
      moduleId={UI.Modules.FAVORITE_USERS}
      emptyRowsNodeGetter={emptyRowsNodeGetter}
      rowClassNameGetter={({ user }: API.FavoriteUser) => user.flags.join(' ')}
    >
      <Column name="User" width={170} flexGrow={4} columnKey="user" cell={<UserCell />} />
      <Column
        name="Description"
        width={130}
        flexGrow={3}
        columnKey="description"
        cell={<ActionMenuCell actions={FavoriteUserActionMenu} />}
      />
      <Column name="Hubs" width={150} flexGrow={4} columnKey="hubs" hideWidth={700} />
      <Column
        name="Last seen"
        width={110}
        flexGrow={1}
        columnKey="last_seen"
        cell={<LastSeenCell />}
      />
      <Column
        name="Always grant a slot"
        width={100}
        flexGrow={1}
        columnKey="auto_grant_slot"
        cell={renderToggle('auto_grant_slot')}
      />
      <Column
        name="Ignore speed limits"
        width={100}
        flexGrow={1}
        columnKey="ignore_speed_limit"
        cell={renderToggle('ignore_speed_limit')}
      />
    </VirtualTable>
  );
};

export default FavoriteUsers;

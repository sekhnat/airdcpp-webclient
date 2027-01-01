import IconConstants from '@/constants/IconConstants';
import PublicHubConstants from '@/constants/PublicHubConstants';
import { loadPublicHubList, movePublicHubList } from '@/services/api/PublicHubApi';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

type Handler = UI.ActionHandler<API.PublicHubList>;

const { LISTS_URL } = PublicHubConstants;

const handleRefresh: Handler = ({ itemData, socket }) =>
  loadPublicHubList(itemData, true, socket);

const handleManage: UI.ActionHandler<void> = ({ navigate }) =>
  navigate('/public-hubs/lists');

const handleAdd: UI.ActionHandler<void> = ({ socket }, url: string) =>
  socket.post(LISTS_URL, { url: url.trim() });

const handleReset: UI.ActionHandler<void> = ({ socket }) =>
  socket.post(`${LISTS_URL}/reset`);

const handleMoveUp: Handler = ({ itemData, socket }) =>
  movePublicHubList(itemData, 'up', socket);

const handleMoveDown: Handler = ({ itemData, socket }) =>
  movePublicHubList(itemData, 'down', socket);

const handleRemove: Handler = ({ itemData, socket }) =>
  socket.delete(`${LISTS_URL}/${itemData.id}`);

export const PublicHubListActionModule = {
  moduleId: UI.Modules.PUBLIC_HUBS,
  subId: 'list',
};

export const PublicHubListRefreshAction = {
  id: 'refresh',
  displayName: 'Refresh',
  access: API.AccessEnum.HUBS_VIEW,
  icon: IconConstants.REFRESH_COLORED,
  handler: handleRefresh,
};

export const PublicHubListManageAction = {
  id: 'manage',
  displayName: 'Manage lists...',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.EDIT,
  handler: handleManage,
};

export const PublicHubListAddAction = {
  id: 'add',
  displayName: 'Add list',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.CREATE,
  input: {
    content: 'Enter the address of the hub list',
    approveCaption: 'Add list',
    inputProps: {
      placeholder: 'https://example.com/hublist.xml.bz2',
      type: 'url',
      required: true,
    },
  },
  handler: handleAdd,
};

export const PublicHubListResetAction = {
  id: 'reset',
  displayName: 'Restore defaults',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.RELOAD,
  confirmation: {
    content: 'Are you sure that you want to replace all hub lists with the default ones?',
    approveCaption: 'Restore defaults',
    rejectCaption: `Don't restore`,
  },
  handler: handleReset,
};

const PublicHubListActions: UI.ActionListType<API.PublicHubList> = {
  moveUp: {
    id: 'moveUp',
    displayName: 'Move up',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: 'arrow up',
    handler: handleMoveUp,
  },
  moveDown: {
    id: 'moveDown',
    displayName: 'Move down',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: 'arrow down',
    handler: handleMoveDown,
  },
  remove: {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the hub list {{item.url}}?',
      approveCaption: 'Remove list',
      rejectCaption: `Don't remove`,
    },
    handler: handleRemove,
  },
};

export const PublicHubListActionMenu = {
  moduleData: PublicHubListActionModule,
  actions: PublicHubListActions,
};

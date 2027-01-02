import { buildOpenLogAction } from '@/actions/ui/log';
import { HubAPIActions } from '@/actions/store/HubActions';
import HubConstants from '@/constants/HubConstants';

import { BuildClearChatAction } from '../decorators/ChatActionDecorator';
import { BuildRemoveSessionAction } from '../decorators/SessionActionDecorator';

import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';
import { MENU_DIVIDER } from '@/constants/ActionConstants';

type Filter = UI.ActionFilter<API.Hub>;
const notFavorite: Filter = ({ itemData: hub }) => !hub.favorite_hub;

const handleFavorite: UI.ActionHandler<API.Hub> = ({ itemData: hub, socket }) => {
  return socket.post(`${HubConstants.SESSIONS_URL}/${hub.id}/favorite`);
};

const handleReconnect: UI.ActionHandler<API.Hub> = ({ itemData: hub, socket }) => {
  return HubAPIActions.reconnect(hub, socket);
};

export const HubReconnectAction = {
  id: 'reconnect',
  displayName: 'Reconnect',
  access: API.AccessEnum.HUBS_EDIT,
  icon: IconConstants.REFRESH_COLORED,
  handler: handleReconnect,
};

export const HubFavoriteAction = {
  id: 'favorite',
  displayName: 'Add to favorites',
  access: API.AccessEnum.HUBS_EDIT,
  icon: IconConstants.FAVORITE,
  filter: notFavorite,
  handler: handleFavorite,
  notifications: {
    onSuccess: 'The hub {{item.identity.name}} was added in favorites',
  },
};

const HubClearChatAction = BuildClearChatAction(
  HubConstants.SESSIONS_URL,
  API.AccessEnum.HUBS_EDIT,
  (sessionStore) => sessionStore.hubs,
);

const HubRemoveAction = BuildRemoveSessionAction(
  HubConstants.SESSIONS_URL,
  API.AccessEnum.HUBS_EDIT,
);

const HubOpenLogAction = buildOpenLogAction<API.Hub>(({ hub_url }) => ({
  type: 'hub',
  hub_url,
}));

const HubActions: UI.ActionListType<API.Hub> = {
  reconnect: HubReconnectAction,
  favorite: HubFavoriteAction,
  clearChat: HubClearChatAction,
  openLog: HubOpenLogAction,
  divider: MENU_DIVIDER,
  remove: HubRemoveAction,
};

export const HubActionModule = {
  moduleId: UI.Modules.HUBS,
};

export const HubActionMenu = {
  moduleData: HubActionModule,
  actions: HubActions,
};

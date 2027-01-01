import { HubAPIActions } from '@/actions/store/HubActions';
import FavoriteHubConstants from '@/constants/FavoriteHubConstants';
import IconConstants from '@/constants/IconConstants';
import { hasCopySupport } from '@/utils/BrowserUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

type Handler = UI.ActionHandler<API.PublicHub>;

const handleConnect: Handler = ({ itemData, ...other }) =>
  HubAPIActions.createSession({ hubUrl: itemData.hub_url }, other);

const handleAddFavorite: Handler = ({ itemData, socket }) =>
  socket.post(FavoriteHubConstants.HUBS_URL, {
    name: itemData.name || itemData.hub_url,
    hub_url: itemData.hub_url,
    hub_description: itemData.description,
  });

const handleCopyAddress: Handler = ({ itemData }) =>
  navigator.clipboard.writeText(itemData.hub_url);

const PublicHubActions: UI.ActionListType<API.PublicHub> = {
  connect: {
    id: 'connect',
    displayName: 'Connect',
    access: API.AccessEnum.HUBS_EDIT,
    icon: IconConstants.CONNECT,
    handler: handleConnect,
  },
  addFavorite: {
    id: 'addFavorite',
    displayName: 'Add to favorites',
    access: API.AccessEnum.FAVORITE_HUBS_EDIT,
    icon: IconConstants.FAVORITE,
    handler: handleAddFavorite,
    notifications: {
      onSuccess: 'The hub {{item.name}} was added in favorites',
    },
  },
  copyAddress: {
    id: 'copyAddress',
    displayName: 'Copy address',
    icon: IconConstants.COPY,
    filter: hasCopySupport,
    handler: handleCopyAddress,
  },
};

export const PublicHubActionMenu = {
  moduleData: {
    moduleId: UI.Modules.PUBLIC_HUBS,
  },
  actions: PublicHubActions,
};

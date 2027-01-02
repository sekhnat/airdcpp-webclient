import FavoriteUserConstants from '@/constants/FavoriteUserConstants';
import PrivateChatConstants from '@/constants/PrivateChatConstants';
import { clearPrivateChatMessages } from '@/services/api/PrivateChatApi';
import { PrivateChatStoreSelector } from '@/stores/session/privateChatSessionSlice';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { buildChatCommands, grantSlot, openFilelist, openLog } from './ChatCommands';
import { formatText } from './ChatCommandUtils';

type Data = UI.ChatCommandData<API.PrivateChat>;

const getEncryptionUrl = ({ id }: API.PrivateChat) =>
  `${PrivateChatConstants.SESSIONS_URL}/${id}/ccpm`;

const handleConnect = async (data: Data) => {
  const { chatSession, socket } = data;
  if (chatSession.ccpm_state.id === API.CCPMStateEnum.CONNECTED) {
    throw new Error(
      formatText(data, 'directConnected', 'There is a direct connection already'),
    );
  }

  await socket.post(getEncryptionUrl(chatSession));
};

const handleDisconnect = async (data: Data) => {
  const { chatSession, socket } = data;
  if (chatSession.ccpm_state.id === API.CCPMStateEnum.DISCONNECTED) {
    throw new Error(
      formatText(data, 'directDisconnected', 'There is no direct connection'),
    );
  }

  await socket.delete(getEncryptionUrl(chatSession));
};

const handleFavorite = async (data: Data) => {
  const { chatSession, socket } = data;
  const { cid, hub_url, nicks } = chatSession.user;
  await socket.post(FavoriteUserConstants.USERS_URL, { user: { cid, hub_url } });
  return formatText(data, 'favoriteUserAdded', '{{nick}} was added in favorites', {
    nick: nicks,
  });
};

const SessionCommands: UI.ChatCommand<API.PrivateChat>[] = [
  {
    name: 'direct',
    aliases: ['encrypted'],
    help: 'Start a direct encrypted connection',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.PRIVATE_CHAT_EDIT,
    handler: handleConnect,
  },
  {
    name: 'disconnect',
    help: 'Close the direct connection',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.PRIVATE_CHAT_EDIT,
    handler: handleDisconnect,
  },
  {
    name: 'fav',
    aliases: ['favorite'],
    help: 'Add the user to favorites',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: handleFavorite,
  },
  {
    name: 'getlist',
    help: 'Browse the share of the user',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.FILELISTS_EDIT,
    handler: (data) => openFilelist(data.chatSession.user, data),
  },
  {
    name: 'grant',
    help: 'Grant an extra slot for the user (10 minutes)',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: (data) => grantSlot(data.chatSession.user, data),
  },
  {
    name: 'log',
    params: '[system|downloads|uploads]',
    help: 'Open the log of the private chat or another log',
    category: UI.ChatCommandCategoryEnum.QUEUE,
    access: API.AccessEnum.ADMIN,
    handler: (data) => {
      const { cid, hub_url } = data.chatSession.user;
      return openLog(data, { '': { type: 'user', user: { cid, hub_url } } });
    },
  },
];

export const PrivateChatCommands = buildChatCommands(
  API.AccessEnum.PRIVATE_CHAT_EDIT,
  clearPrivateChatMessages,
  PrivateChatStoreSelector,
  SessionCommands,
);

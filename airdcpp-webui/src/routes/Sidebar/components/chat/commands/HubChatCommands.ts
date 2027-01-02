import { HubAPIActions } from '@/actions/store/HubActions';
import { PrivateChatAPIActions } from '@/actions/store/PrivateChatActions';
import FavoriteHubConstants from '@/constants/FavoriteHubConstants';
import HubConstants from '@/constants/HubConstants';
import { clearHubChatMessages, sendHubPassword } from '@/services/api/HubApi';
import { HubStoreSelector } from '@/stores/session/hubSessionSlice';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { findHubUser, formatText } from './ChatCommandUtils';
import { buildChatCommands, grantSlot, openFilelist, openLog } from './ChatCommands';

type Data = UI.ChatCommandData<API.Hub>;

const getHubUrl = (hub: API.Hub) => `${HubConstants.SESSIONS_URL}/${hub.id}`;

const getUser = async (data: Data) => {
  const { params, chatSession, socket } = data;
  const match = await findHubUser(params, chatSession.hub_url, socket);
  if (!match) {
    throw new Error(
      formatText(data, 'userNotFound', 'The user {{nick}} was not found in the hub', {
        nick: params,
      }),
    );
  }

  return match;
};

const handleMessage = async (data: Data) => {
  const { user, rest } = await getUser(data);
  await PrivateChatAPIActions.createSession(user, data);
  if (rest) {
    PrivateChatAPIActions.sendChatMessage(data.socket, { id: user.cid }, { text: rest });
  }
};

const handleGetList = async (data: Data) => {
  const { user } = await getUser(data);
  await openFilelist(user, data);
};

const handleGrant = async (data: Data) => {
  const { user } = await getUser(data);
  return grantSlot(user, data);
};

const handleJoin = async (data: Data) => {
  await HubAPIActions.createSession({ hubUrl: data.params }, data);
};

const handlePassword = async (data: Data) => {
  const { params, chatSession, socket } = data;
  if (chatSession.connect_state.id !== API.HubConnectStateEnum.PASSWORD) {
    throw new Error(
      formatText(data, 'passwordNotNeeded', `The hub isn't asking for a password`),
    );
  }

  await sendHubPassword(chatSession, params, socket);
};

const handleShowJoins = async (data: Data) => {
  const { chatSession, socket } = data;
  const show_joins = !chatSession.settings.show_joins;
  await socket.patch(getHubUrl(chatSession), { show_joins });
  return show_joins
    ? formatText(data, 'joinsShown', 'Joining and leaving users are shown')
    : formatText(data, 'joinsHidden', 'Joining and leaving users are not shown');
};

const handleFavoriteShowJoins = async (data: Data) => {
  const { chatSession, socket } = data;
  const fav_show_joins = !chatSession.settings.fav_show_joins;
  await socket.patch(getHubUrl(chatSession), { fav_show_joins });
  return fav_show_joins
    ? formatText(
        data,
        'favoriteJoinsShown',
        'Joining and leaving favorite users are shown',
      )
    : formatText(
        data,
        'favoriteJoinsHidden',
        'Joining and leaving favorite users are not shown',
      );
};

const handleFavorite = async (data: Data) => {
  const { chatSession, socket } = data;
  await socket.post(`${getHubUrl(chatSession)}/favorite`);
  return formatText(data, 'favoriteHubAdded', 'The hub was added in favorites');
};

const MAX_FAVORITES = 10000;

const handleRemoveFavorite = async (data: Data) => {
  const { chatSession, socket } = data;

  // The favorite ID of the session isn't updated when changing the favorite hubs
  const favorites = await socket.get<API.FavoriteHubEntry[]>(
    `${FavoriteHubConstants.HUBS_URL}/0/${MAX_FAVORITES}`,
  );
  const favorite = favorites.find(({ hub_url }) => hub_url === chatSession.hub_url);
  if (!favorite) {
    throw new Error(formatText(data, 'notFavoriteHub', `The hub isn't a favorite`));
  }

  await socket.delete(`${FavoriteHubConstants.HUBS_URL}/${favorite.id}`);
  return formatText(data, 'favoriteHubRemoved', 'The hub was removed from favorites');
};

const getTopic = (data: Data) => {
  const { description } = data.chatSession.identity;
  if (!description) {
    throw new Error(formatText(data, 'noTopic', `The hub doesn't have a topic`));
  }

  return description;
};

const handleOpenTopicLinks = (data: Data) => {
  const links = getTopic(data).match(/https?:\/\/[^\s<>"]+/gi) ?? [];
  if (!links.length) {
    throw new Error(
      formatText(data, 'noTopicLinks', 'There are no links in the topic of the hub'),
    );
  }

  // Browsers allow opening only one window at a time
  const uniqueLinks = [...new Set(links)];
  if (uniqueLinks.length > 1) {
    return uniqueLinks.join('\n');
  }

  window.open(uniqueLinks[0], '_blank', 'noopener,noreferrer');
  return undefined;
};

const handleAllow = async ({ chatSession, socket }: Data) => {
  await socket.post(`${getHubUrl(chatSession)}/connect_untrusted`);
};

const SessionCommands: UI.ChatCommand<API.Hub>[] = [
  {
    name: 'join',
    params: '<address>',
    help: 'Connect to a hub',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handleJoin,
  },
  {
    name: 'password',
    params: '<password>',
    help: 'Send the password requested by the hub',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handlePassword,
  },
  {
    name: 'allow',
    help: 'Connect once without checking the certificate of the hub',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handleAllow,
  },
  {
    name: 'topic',
    help: 'Show the topic of the hub',
    category: UI.ChatCommandCategoryEnum.CHAT,
    handler: getTopic,
  },
  {
    name: 'ctopic',
    help: 'Open the link in the topic of the hub',
    category: UI.ChatCommandCategoryEnum.CHAT,
    handler: handleOpenTopicLinks,
  },
  {
    name: 'showjoins',
    help: 'Show or hide messages about joining and leaving users',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handleShowJoins,
  },
  {
    name: 'favshowjoins',
    help: 'Show or hide messages about joining and leaving favorite users',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handleFavoriteShowJoins,
  },
  {
    name: 'fav',
    aliases: ['favorite'],
    help: 'Add the hub to favorites',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.HUBS_EDIT,
    handler: handleFavorite,
  },
  {
    name: 'removefav',
    aliases: ['removefavorite'],
    help: 'Remove the hub from favorites',
    category: UI.ChatCommandCategoryEnum.CHAT,
    access: API.AccessEnum.FAVORITE_HUBS_EDIT,
    handler: handleRemoveFavorite,
  },
  {
    name: 'pm',
    params: '<nick> [message]',
    help: 'Open a private chat',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.PRIVATE_CHAT_EDIT,
    handler: handleMessage,
  },
  {
    name: 'getlist',
    params: '<nick>',
    help: 'Browse the share of a user',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.FILELISTS_EDIT,
    handler: handleGetList,
  },
  {
    name: 'grant',
    params: '<nick>',
    help: 'Grant an extra slot for a user (10 minutes)',
    category: UI.ChatCommandCategoryEnum.USERS,
    access: API.AccessEnum.SETTINGS_EDIT,
    handler: handleGrant,
  },
  {
    name: 'log',
    params: '[status|system|downloads|uploads]',
    help: 'Open the log of the hub or another log',
    category: UI.ChatCommandCategoryEnum.QUEUE,
    access: API.AccessEnum.ADMIN,
    handler: (data) => {
      const { hub_url } = data.chatSession;
      return openLog(data, {
        '': { type: 'hub', hub_url },
        status: { type: 'hub_status', hub_url },
      });
    },
  },
];

export const HubChatCommands = buildChatCommands(
  API.AccessEnum.HUBS_EDIT,
  clearHubChatMessages,
  HubStoreSelector,
  SessionCommands,
);

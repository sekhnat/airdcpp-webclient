import { buildOpenLogAction } from '@/actions/ui/log';
import IconConstants from '@/constants/IconConstants';

import FavoriteUserConstants from '@/constants/FavoriteUserConstants';
import UserConstants from '@/constants/UserConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { HubUserFlag } from '@/types/api';
import { MENU_DIVIDER } from '@/constants/ActionConstants';
import { PrivateChatAPIActions } from '@/actions/store/PrivateChatActions';
import { FilelistAPIActions } from '@/actions/store/FilelistActions';
import { matchFilelistQueue } from '@/services/api/FilelistApi';

export interface ActionUserData {
  id: string | API.HintedUserBase;
  user: UI.ActionUserType;
  directory?: string;
}

type Filter = UI.ActionFilter<ActionUserData>;
const checkFlags: Filter = ({ itemData: { user } }) => {
  const flags = user.flags as HubUserFlag[];
  return !flags.includes('self') && !flags.includes('hidden');
};

const checkIgnore: Filter = (data) => {
  const flags = data.itemData.user.flags as HubUserFlag[];
  return !flags.includes('ignored') && checkFlags(data);
};

const checkUnignore: Filter = ({ itemData: { user } }) => {
  const flags = user.flags as HubUserFlag[];
  return flags.includes('ignored');
};

const isFavorite: Filter = ({ itemData: { user } }) => {
  const flags = user.flags as HubUserFlag[];
  return flags.includes('favorite');
};

const checkFavorite: Filter = (data) => !isFavorite(data) && checkFlags(data);

const hasReservedSlot: Filter = ({ itemData: { user } }) => {
  const flags = user.flags as HubUserFlag[];
  return flags.includes('reserved_slot');
};

type Handler = UI.ActionHandler<ActionUserData, UI.ActionMenuItemDataValueType>;

const handleMessage: Handler = ({ itemData: userData, ...other }) => {
  return PrivateChatAPIActions.createSession(userData.user, other);
};

const handleBrowse: Handler = ({ itemData: userData, ...other }) => {
  const createData = {
    user: userData.user,
    path: userData.directory,
  };

  return FilelistAPIActions.createRemoteSession(createData, other);
};

const handleBrowseFull: Handler = ({ itemData: userData, ...other }) => {
  const createData = {
    user: userData.user,
    path: userData.directory,
    fullList: true,
  };

  return FilelistAPIActions.createRemoteSession(createData, other);
};

const handleMatchQueue: Handler = ({ itemData: userData, socket }) => {
  return matchFilelistQueue(userData.user, undefined, socket);
};

const handleIgnore: Handler = ({ itemData: userData, socket }) => {
  return socket.post(`${UserConstants.IGNORES_URL}/${userData.user.cid}`);
};

const handleUnignore: UI.ActionHandler<ActionUserData> = ({
  itemData: userData,
  socket,
}) => {
  return socket.delete(`${UserConstants.IGNORES_URL}/${userData.user.cid}`);
};

const handleFavorite: Handler = ({ itemData: { user }, socket }) => {
  // Offline users may not have any hub
  const hubUrl =
    user.hub_url || ('hub_urls' in user ? user.hub_urls.find(() => true) : undefined);
  return socket.post(FavoriteUserConstants.USERS_URL, {
    user: {
      cid: user.cid,
      hub_url: hubUrl,
    },
  });
};

const handleUnfavorite: Handler = ({ itemData: { user }, socket }) => {
  return socket.delete(`${FavoriteUserConstants.USERS_URL}/${user.cid}`);
};

const handleRemoveSlot: Handler = ({ itemData: { user }, socket }) => {
  return socket.delete(`${UserConstants.SLOTS_URL}/${user.cid}`);
};

const createGrantHandler = (duration: number) => {
  const grantHandler: UI.ActionHandler<ActionUserData> = ({
    itemData: userData,
    socket,
  }) => {
    return socket.post(`${UserConstants.SLOTS_URL}/${userData.user.cid}`, {
      hub_url: userData.user.hub_url,
      duration,
    });
  };

  return grantHandler;
};

const NicksUnifier = (itemData: ActionUserData) => {
  const nicks = itemData.user.nicks || itemData.user.nick;
  return {
    nicks,
  };
};

export const UserFileActions = ['message', 'browse'];

export const UserMessageAction = {
  id: 'message',
  displayName: 'Send message',
  access: API.AccessEnum.PRIVATE_CHAT_EDIT,
  filter: checkFlags,
  icon: IconConstants.MESSAGE,
  handler: handleMessage,
};

export const UserBrowseAction = {
  id: 'browse',
  displayName: 'Browse share',
  access: API.AccessEnum.FILELISTS_EDIT,
  filter: checkFlags,
  icon: IconConstants.FILELIST,
  handler: handleBrowse,
};

export const UserBrowseFullAction = {
  id: 'browseFull',
  displayName: 'Browse share (full list)',
  access: API.AccessEnum.FILELISTS_EDIT,
  filter: checkFlags,
  icon: IconConstants.FILELIST,
  handler: handleBrowseFull,
};

export const UserMatchQueueAction = {
  id: 'matchQueue',
  displayName: 'Match queue',
  access: API.AccessEnum.QUEUE_EDIT,
  filter: checkFlags,
  icon: IconConstants.QUEUE_COLORED,
  handler: handleMatchQueue,
  notifications: {
    onSuccess: 'The filelist of {{item.nicks}} will be matched against the queue',
    itemConverter: NicksUnifier,
  },
};

export const UserIgnoreAction = {
  id: 'ignore',
  displayName: 'Ignore messages',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: checkIgnore,
  icon: IconConstants.IGNORE,
  handler: handleIgnore,
  notifications: {
    onSuccess: 'User {{item.nicks}} was added in ignored users',
    itemConverter: NicksUnifier,
  },
};

export const UserUnignoreAction = {
  id: 'unignore',
  displayName: 'Unignore messages',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: checkUnignore,
  icon: IconConstants.UNIGNORE,
  handler: handleUnignore,
  notifications: {
    onSuccess: 'User {{item.nicks}} was removed from ignored users',
    itemConverter: NicksUnifier,
  },
};

export const UserFavoriteAction = {
  id: 'favorite',
  displayName: 'Add to favorites',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: checkFavorite,
  icon: IconConstants.FAVORITE,
  handler: handleFavorite,
  notifications: {
    onSuccess: 'User {{item.nicks}} was added in favorites',
    itemConverter: NicksUnifier,
  },
};

export const UserUnfavoriteAction = {
  id: 'unfavorite',
  displayName: 'Remove from favorites',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: isFavorite,
  icon: IconConstants.UNFAVORITE,
  handler: handleUnfavorite,
  notifications: {
    onSuccess: 'User {{item.nicks}} was removed from favorites',
    itemConverter: NicksUnifier,
  },
};

export const UserRemoveSlotAction = {
  id: 'removeSlot',
  displayName: 'Remove extra slot',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: hasReservedSlot,
  icon: IconConstants.REMOVE,
  handler: handleRemoveSlot,
  notifications: {
    onSuccess: 'The extra slot of user {{item.nicks}} was removed',
    itemConverter: NicksUnifier,
  },
};

const CommonGrantAction = {
  icon: 'clock outline',
  access: API.AccessEnum.SETTINGS_EDIT,
  filter: checkFlags,

  notifications: {
    onSuccess: 'Granted slot for user {{item.nicks}}',
    itemConverter: NicksUnifier,
  },
};

export const UserGrantMinutesAction = {
  id: 'grantMinutes',
  displayName: 'Grant extra slot (10 min)',
  handler: createGrantHandler(10 * 60),
  ...CommonGrantAction,
};

export const UserGrantHourAction = {
  id: 'grantHour',
  displayName: 'Grant extra slot (hour)',
  handler: createGrantHandler(3600),
  ...CommonGrantAction,
};

export const UserGrantDayAction = {
  id: 'grantDay',
  displayName: 'Grant extra slot (day)',
  handler: createGrantHandler(24 * 3600),
  ...CommonGrantAction,
};

export const UserGrantWeekAction = {
  id: 'grantWeek',
  displayName: 'Grant extra slot (week)',
  handler: createGrantHandler(7 * 24 * 3600),
  ...CommonGrantAction,
};

const UserOpenLogAction = buildOpenLogAction<ActionUserData>(
  ({ user }) => {
    // The hub address is used only for finding out the nick
    const hubUrl = 'hub_url' in user ? user.hub_url : user.hub_urls[0];
    return {
      type: 'user',
      user: { cid: user.cid, hub_url: hubUrl ?? '' },
    };
  },
  {
    displayName: 'Open private chat log',
    filter: checkFlags,
  },
);

const UserActions: UI.ActionListType<ActionUserData> = {
  message: UserMessageAction,
  browse: UserBrowseAction,
  browseFull: UserBrowseFullAction,
  matchQueue: UserMatchQueueAction,
  divider: MENU_DIVIDER,
  favorite: UserFavoriteAction,
  unfavorite: UserUnfavoriteAction,
  ignore: UserIgnoreAction,
  unignore: UserUnignoreAction,
  openLog: UserOpenLogAction,
  grant: {
    id: 'slots',
    displayName: 'Extra slots',
    icon: IconConstants.UPLOAD,
    children: {
      grant10: UserGrantMinutesAction,
      grantHour: UserGrantHourAction,
      grantDay: UserGrantDayAction,
      grantWeek: UserGrantWeekAction,
      removeSlot: UserRemoveSlotAction,
    },
  },
};

export const UserActionModule = {
  moduleId: UI.Modules.COMMON,
  subId: 'user',
};

export const UserActionMenu = {
  moduleData: UserActionModule,
  actions: UserActions,
};

import { buildOpenLogAction } from '@/actions/ui/log';
import PrivateChatConstants from '@/constants/PrivateChatConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';
import { BuildRemoveSessionAction } from '../decorators/SessionActionDecorator';
import { BuildClearChatAction } from '../decorators/ChatActionDecorator';

const PrivateChatClearChatAction = BuildClearChatAction(
  PrivateChatConstants.SESSIONS_URL,
  API.AccessEnum.PRIVATE_CHAT_EDIT,
  (sessionStore) => sessionStore.privateChats,
);

const PrivateChatRemoveAction = BuildRemoveSessionAction(
  PrivateChatConstants.SESSIONS_URL,
  API.AccessEnum.PRIVATE_CHAT_EDIT,
);

const PrivateChatOpenLogAction = buildOpenLogAction<API.PrivateChat>(({ user }) => ({
  type: 'user',
  user: { cid: user.cid, hub_url: user.hub_url },
}));

const PrivateChatActions: UI.ActionListType<API.PrivateChat> = {
  clearChat: PrivateChatClearChatAction,
  openLog: PrivateChatOpenLogAction,
  remove: PrivateChatRemoveAction,
};

export const PrivateChatActionModule = {
  moduleId: UI.Modules.MESSAGES,
};

export const PrivateChatActionMenu = {
  moduleData: PrivateChatActionModule,
  actions: PrivateChatActions,
};

import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

type SessionType = UI.SessionItemBase;

export const BuildClearChatAction = (
  sessionUrl: string,
  editAccess: API.AccessEnum,
  storeSelector: UI.MessageStoreSelector,
) => {
  const handleClear: UI.ActionHandler<SessionType> = async ({
    itemData: session,
    socket,
    sessionStore,
  }) => {
    await socket.delete(`${sessionUrl}/${session.id}/messages`);

    // There is no event if there are only private messages
    storeSelector(sessionStore).messages.clearMessages(session.id);
  };

  const ClearChatAction = {
    id: 'clear',
    displayName: 'Clear chat',
    access: editAccess,
    icon: IconConstants.CLEAR,
    handler: handleClear,
  };

  return ClearChatAction;
};

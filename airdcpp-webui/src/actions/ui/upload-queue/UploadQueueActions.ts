import IconConstants from '@/constants/IconConstants';
import UploadQueueConstants from '@/constants/UploadQueueConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const handleRemoveUser: UI.ActionHandler<API.UploadQueueItem> = ({
  itemData: { user },
  socket,
}) => {
  return socket.delete(`${UploadQueueConstants.USERS_URL}/${user.cid}`);
};

export const UploadQueueRemoveUserAction = {
  id: 'removeUser',
  displayName: 'Remove user from upload queue',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.REMOVE,
  handler: handleRemoveUser,
};

const UploadQueueItemActions: UI.ActionListType<API.UploadQueueItem> = {
  removeUser: UploadQueueRemoveUserAction,
};

export const UploadQueueItemActionMenu = {
  moduleData: {
    moduleId: UI.Modules.UPLOAD_QUEUE,
  },
  actions: UploadQueueItemActions,
};

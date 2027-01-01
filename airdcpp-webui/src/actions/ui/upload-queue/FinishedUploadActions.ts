import FinishedUploadConstants from '@/constants/FinishedUploadConstants';
import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const handleRemove: UI.ActionHandler<API.FinishedUpload> = ({ itemData, socket }) =>
  socket.delete(`${FinishedUploadConstants.MODULE_URL}/${itemData.id}`);

const handleClear: UI.ActionHandler<void> = ({ socket }) =>
  socket.delete(FinishedUploadConstants.MODULE_URL);

export const FinishedUploadActionModule = {
  moduleId: UI.Modules.UPLOAD_QUEUE,
  subId: 'finished',
};

export const FinishedUploadClearAction = {
  id: 'clear',
  displayName: 'Clear list',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.CLEAR,
  confirmation: {
    content: 'Are you sure that you want to clear the list of finished uploads?',
    approveCaption: 'Clear uploads',
    rejectCaption: `Don't clear`,
  },
  handler: handleClear,
};

const FinishedUploadActions: UI.ActionListType<API.FinishedUpload> = {
  remove: {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.TRANSFERS,
    icon: IconConstants.REMOVE,
    handler: handleRemove,
  },
};

export const FinishedUploadActionMenu = {
  moduleData: FinishedUploadActionModule,
  actions: FinishedUploadActions,
};

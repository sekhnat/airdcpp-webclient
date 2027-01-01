import { MENU_DIVIDER } from '@/constants/ActionConstants';
import FilelistConstants from '@/constants/FilelistConstants';
import IconConstants from '@/constants/IconConstants';
import { matchFilelistRules } from '@/services/api/FilelistApi';

import * as API from '@/types/api';
import * as UI from '@/types/ui';
import { BuildRemoveSessionAction } from '../decorators/SessionActionDecorator';

const FilelistRemoveAction = BuildRemoveSessionAction(
  FilelistConstants.SESSIONS_URL,
  API.AccessEnum.FILELISTS_EDIT,
);

const handleMatchRules: UI.ActionHandler<API.FilelistSession> = ({
  itemData: filelist,
  socket,
}) => matchFilelistRules(filelist, socket);

const FilelistMatchRulesAction = {
  id: 'matchRules',
  displayName: 'Match filelist rules',
  access: API.AccessEnum.FILELISTS_VIEW,
  icon: IconConstants.FILTER,
  handler: handleMatchRules,
  notifications: {
    onSuccess:
      'The filelist will be matched, results are shown in the root directory of the list',
  },
};

const FilelistSessionActions: UI.ActionListType<API.FilelistSession> = {
  matchRules: FilelistMatchRulesAction,
  divider: MENU_DIVIDER,
  remove: FilelistRemoveAction,
};

export const FilelistSessionActionModule = {
  moduleId: UI.Modules.FILELISTS,
};

export const FilelistSessionActionMenu = {
  moduleData: FilelistSessionActionModule,
  actions: FilelistSessionActions,
};

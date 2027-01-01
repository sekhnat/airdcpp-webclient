import FilelistRuleConstants from '@/constants/FilelistRuleConstants';
import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

// There are no events for filelist rules, the list must be updated after each action
type UpdateHandler = () => void;

type Handler = UI.ActionHandler<API.FilelistRule>;

const { RULES_URL } = FilelistRuleConstants;

const handleCreate: UI.ActionHandler<void> = ({ navigate }) => {
  navigate('rules');
};

const handleEdit: Handler = ({ itemData: rule, navigate }) => {
  navigate(`rules/${rule.id}`);
};

export const FilelistRuleActionModule = {
  moduleId: [UI.Modules.SETTINGS, 'downloads', 'filelistRules'],
};

export const FilelistRuleCreateAction = {
  id: 'create',
  displayName: 'Add rule',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.CREATE,
  handler: handleCreate,
};

const createMoveAction = (
  id: string,
  displayName: string,
  direction: 'up' | 'down',
  onUpdated: UpdateHandler,
) => {
  const handleMove: Handler = async ({ itemData: rule, socket }) => {
    await socket.post(`${RULES_URL}/${rule.id}/move`, { direction });
    onUpdated();
  };

  return {
    id,
    displayName,
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: `arrow ${direction}`,
    handler: handleMove,
  };
};

const createRemoveAction = (onUpdated: UpdateHandler) => {
  const handleRemove: Handler = async ({ itemData: rule, socket }) => {
    await socket.delete(`${RULES_URL}/${rule.id}`);
    onUpdated();
  };

  return {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.SETTINGS_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the rule {{item.pattern}}?',
      approveCaption: 'Remove rule',
      rejectCaption: `Don't remove`,
    },
    handler: handleRemove,
  };
};

export const createFilelistRuleActionMenu = (onUpdated: UpdateHandler) => {
  const actions: UI.ActionListType<API.FilelistRule> = {
    edit: {
      id: 'edit',
      displayName: 'Edit',
      access: API.AccessEnum.SETTINGS_EDIT,
      icon: IconConstants.EDIT,
      handler: handleEdit,
    },
    moveUp: createMoveAction('moveUp', 'Move up', 'up', onUpdated),
    moveDown: createMoveAction('moveDown', 'Move down', 'down', onUpdated),
    remove: createRemoveAction(onUpdated),
  };

  return {
    moduleData: FilelistRuleActionModule,
    actions,
  };
};

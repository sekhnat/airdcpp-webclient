import IconConstants from '@/constants/IconConstants';
import UserCommandConstants from '@/constants/UserCommandConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

// There are no events for user commands, the list must be updated after each action
type UpdateHandler = () => void;

type Handler = UI.ActionHandler<API.UserCommand>;
type Filter = UI.ActionFilter<API.UserCommand>;

// Separators are only used by other applications
const isEditable: Filter = ({ itemData: { type } }) =>
  type !== API.UserCommandTypeEnum.SEPARATOR;

const handleCreate: UI.ActionHandler<void> = ({ navigate }) => {
  navigate('commands');
};

const handleEdit: Handler = ({ itemData: command, navigate }) => {
  navigate(`commands/${command.id}`);
};

export const UserCommandCreateAction = {
  id: 'create',
  displayName: 'Add command',
  access: API.AccessEnum.USER_COMMANDS_EDIT,
  icon: IconConstants.CREATE,
  handler: handleCreate,
};

export const UserCommandActionModule = {
  moduleId: [UI.Modules.SETTINGS, 'profile', 'hubCommands'],
};

const createMoveAction = (
  id: string,
  displayName: string,
  direction: 'up' | 'down',
  onUpdated: UpdateHandler,
) => {
  const handleMove: Handler = async ({ itemData: command, socket }) => {
    await socket.post(`${UserCommandConstants.COMMANDS_URL}/${command.id}/move`, {
      direction,
    });
    onUpdated();
  };

  return {
    id,
    displayName,
    access: API.AccessEnum.USER_COMMANDS_EDIT,
    icon: `arrow ${direction}`,
    handler: handleMove,
  };
};

const createRemoveAction = (onUpdated: UpdateHandler) => {
  const handleRemove: Handler = async ({ itemData: command, socket }) => {
    await socket.delete(`${UserCommandConstants.COMMANDS_URL}/${command.id}`);
    onUpdated();
  };

  return {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.USER_COMMANDS_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the command {{item.name}}?',
      approveCaption: 'Remove command',
      rejectCaption: `Don't remove`,
    },
    handler: handleRemove,
  };
};

export const createUserCommandActionMenu = (onUpdated: UpdateHandler) => {
  const actions: UI.ActionListType<API.UserCommand> = {
    edit: {
      id: 'edit',
      displayName: 'Edit',
      access: API.AccessEnum.USER_COMMANDS_EDIT,
      filter: isEditable,
      icon: IconConstants.EDIT,
      handler: handleEdit,
    },
    moveUp: createMoveAction('moveUp', 'Move up', 'up', onUpdated),
    moveDown: createMoveAction('moveDown', 'Move down', 'down', onUpdated),
    remove: createRemoveAction(onUpdated),
  };

  return {
    moduleData: UserCommandActionModule,
    actions,
  };
};

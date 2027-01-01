import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

// The name is the ID
export interface AutoSearchGroupItem {
  id: API.AutoSearchGroup;
}

type Handler = UI.ActionHandler<AutoSearchGroupItem>;

const GROUPS_URL = '/auto-search/groups';

const handleManage: UI.ActionHandler<void> = ({ navigate }) => navigate(GROUPS_URL);

const handleCreate: UI.ActionHandler<void> = ({ socket }, name: string) =>
  socket.post(AutoSearchConstants.GROUPS_URL, { name });

const handleRename: Handler = ({ itemData: { id: name }, socket }, newName: string) =>
  socket.post(`${AutoSearchConstants.GROUPS_URL}/rename`, { name, new_name: newName });

const handleRemove: Handler = (
  { itemData: { id: name }, socket },
  removeItems: boolean,
) =>
  socket.post(`${AutoSearchConstants.GROUPS_URL}/remove`, {
    name,
    remove_items: removeItems,
  });

const createMoveAction = (id: string, displayName: string, direction: 'up' | 'down') => ({
  id,
  displayName,
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  icon: `arrow ${direction}`,
  handler: (({ itemData: { id: name }, socket }) =>
    socket.post(`${AutoSearchConstants.GROUPS_URL}/move`, {
      name,
      direction,
    })) as Handler,
});

export const AutoSearchGroupActionModule = {
  moduleId: UI.Modules.AUTO_SEARCH,
  subId: 'group',
};

export const AutoSearchManageGroupsAction = {
  id: 'manageGroups',
  displayName: 'Manage groups',
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  icon: IconConstants.FOLDER,
  handler: handleManage,
};

export const AutoSearchCreateGroupAction = {
  id: 'create',
  displayName: 'Add group',
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  icon: IconConstants.CREATE,
  input: {
    content: 'Enter a name for the group',
    approveCaption: 'Add',
    inputProps: {
      placeholder: 'Group name',
      required: true,
    },
  },
  handler: handleCreate,
};

const AutoSearchGroupActions: UI.ActionListType<AutoSearchGroupItem> = {
  rename: {
    id: 'rename',
    displayName: 'Rename',
    access: API.AccessEnum.AUTO_SEARCH_EDIT,
    icon: IconConstants.EDIT,
    input: ({ id }) => ({
      content: 'Enter a new name for the group {{item.id}}',
      approveCaption: 'Rename',
      inputProps: {
        placeholder: 'Group name',
        defaultValue: id,
        required: true,
      },
    }),
    handler: handleRename,
  },
  moveUp: createMoveAction('moveUp', 'Move up', 'up'),
  moveDown: createMoveAction('moveDown', 'Move down', 'down'),
  remove: {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.AUTO_SEARCH_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the group {{item.id}}?',
      approveCaption: 'Remove group',
      rejectCaption: `Don't remove`,
      checkboxCaption: 'Remove the auto searches in the group as well',
    },
    handler: handleRemove,
  },
};

export const AutoSearchGroupActionMenu = {
  moduleData: AutoSearchGroupActionModule,
  actions: AutoSearchGroupActions,
};

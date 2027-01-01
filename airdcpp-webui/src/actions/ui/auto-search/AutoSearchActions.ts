import { Location, NavigateFunction } from 'react-router';

import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';
import { updateAutoSearch } from '@/services/api/AutoSearchApi';
import { pushUnique } from '@/utils/BrowserUtils';
import { searchStringForeground } from '@/utils/SearchUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const AUTO_SEARCH_URL = '/auto-search';

// Initial values for the dialog
export interface NewAutoSearchState {
  source?: Partial<API.AutoSearch>;
}

export const openAutoSearchDialog = (
  source: NewAutoSearchState['source'],
  location: Location,
  navigate: NavigateFunction,
) => {
  const state: NewAutoSearchState = { source };
  pushUnique(`${AUTO_SEARCH_URL}/entries`, { state }, location, navigate);
};

type Handler = UI.ActionHandler<API.AutoSearch>;
type Filter = UI.ActionFilter<API.AutoSearch>;

const usingNumbers = ({ use_params, search_string }: API.AutoSearch) =>
  use_params && search_string.includes('%[inc]');

const isEnabled: Filter = ({ itemData }) => itemData.enabled;
const isDisabled: Filter = ({ itemData }) => !itemData.enabled;
const hasError: Filter = ({ itemData }) => !!itemData.last_error;
const hasFinished: Filter = ({ itemData }) => !!itemData.bundles.finished.length;
const canIncrease: Filter = ({ itemData }) =>
  usingNumbers(itemData) &&
  (!itemData.max_number || itemData.current_number < itemData.max_number);
const canDecrease: Filter = ({ itemData }) =>
  usingNumbers(itemData) && itemData.current_number > 0;

// The display name of items with parameters is "<formatted search string> (<search string>)"
export const getFormattedSearchString = ({
  display_name,
  search_string,
  use_params,
}: Pick<API.AutoSearch, 'display_name' | 'search_string' | 'use_params'>) =>
  use_params ? display_name.slice(0, -(search_string.length + 3)) : search_string;

const handleCreate: UI.ActionHandler<void> = ({ location, navigate }) =>
  openAutoSearchDialog(undefined, location, navigate);

const handleEdit: Handler = ({ itemData, navigate }) =>
  navigate(`${AUTO_SEARCH_URL}/entries/${itemData.id}`);

const handleDuplicate: Handler = ({ itemData, location, navigate }) =>
  openAutoSearchDialog(itemData, location, navigate);

const handleSearch: Handler = ({ itemData, socket }) =>
  socket.post(`${AutoSearchConstants.ITEMS_URL}/${itemData.id}/search`);

const handleSearchForeground: Handler = ({ itemData, location, navigate }) =>
  searchStringForeground(getFormattedSearchString(itemData), location, navigate);

const handleEnable: Handler = ({ itemData, socket }) =>
  updateAutoSearch(itemData, { enabled: true }, socket);

const handleDisable: Handler = ({ itemData, socket }) =>
  updateAutoSearch(itemData, { enabled: false }, socket);

const handleClearPaths: Handler = ({ itemData, socket }) =>
  socket.delete(`${AutoSearchConstants.ITEMS_URL}/${itemData.id}/finished_paths`);

const handleClearError: Handler = ({ itemData, socket }) =>
  socket.delete(`${AutoSearchConstants.ITEMS_URL}/${itemData.id}/error`);

const handleRemove: Handler = ({ itemData, socket }) =>
  socket.delete(`${AutoSearchConstants.ITEMS_URL}/${itemData.id}`);

const createNumberAction = (
  id: string,
  displayName: string,
  direction: 'up' | 'down',
  filter: Filter,
) => ({
  id,
  displayName,
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  icon: `arrow ${direction}`,
  filter,
  handler: (({ itemData, socket }) =>
    socket.post(`${AutoSearchConstants.ITEMS_URL}/${itemData.id}/number`, {
      direction,
    })) as Handler,
});

const createGroupAction = (id: string, displayName: string, group: string) => ({
  id,
  displayName,
  // Don't translate the names of the groups
  plainName: !!group,
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  filter: (({ itemData }) => itemData.group !== group) as Filter,
  handler: (({ itemData, socket }) =>
    updateAutoSearch(itemData, { group }, socket)) as Handler,
});

export const AutoSearchActionModule = {
  moduleId: UI.Modules.AUTO_SEARCH,
};

export const AutoSearchCreateAction = {
  id: 'create',
  displayName: 'Add auto search',
  access: API.AccessEnum.AUTO_SEARCH_EDIT,
  icon: IconConstants.CREATE,
  handler: handleCreate,
};

export const createAutoSearchActionMenu = (groups: API.AutoSearchGroup[]) => {
  const actions: UI.ActionListType<API.AutoSearch> = {
    search: {
      id: 'search',
      displayName: 'Search now',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.SEARCH,
      handler: handleSearch,
      notifications: {
        onSuccess: 'The item {{item.display_name}} was searched for',
      },
    },
    searchForeground: {
      id: 'searchForeground',
      displayName: 'Show search results',
      access: API.AccessEnum.SEARCH,
      icon: IconConstants.FIND,
      handler: handleSearchForeground,
    },
    divider1: null,
    enable: {
      id: 'enable',
      displayName: 'Enable',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.ENABLE,
      filter: isDisabled,
      handler: handleEnable,
    },
    disable: {
      id: 'disable',
      displayName: 'Disable',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.DISABLE,
      filter: isEnabled,
      handler: handleDisable,
    },
    edit: {
      id: 'edit',
      displayName: 'Edit',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.EDIT,
      handler: handleEdit,
    },
    duplicate: {
      id: 'duplicate',
      displayName: 'Duplicate',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.COPY,
      handler: handleDuplicate,
    },
    ...(!!groups.length && {
      group: {
        id: 'group',
        displayName: 'Move to group',
        icon: IconConstants.FOLDER,
        children: {
          none: createGroupAction('none', 'No group', ''),
          ...groups.reduce(
            (reduced, name) => {
              const id = `group_${name}`;
              reduced[id] = createGroupAction(id, name, name);
              return reduced;
            },
            {} as Record<string, ReturnType<typeof createGroupAction>>,
          ),
        },
      },
    }),
    divider2: null,
    increaseNumber: createNumberAction(
      'increaseNumber',
      'Increase number',
      'up',
      canIncrease,
    ),
    decreaseNumber: createNumberAction(
      'decreaseNumber',
      'Decrease number',
      'down',
      canDecrease,
    ),
    clearPaths: {
      id: 'clearPaths',
      displayName: 'Clear finished paths',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.CLEAR,
      filter: hasFinished,
      handler: handleClearPaths,
    },
    clearError: {
      id: 'clearError',
      displayName: 'Clear error',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.CLEAR,
      filter: hasError,
      handler: handleClearError,
    },
    divider3: null,
    remove: {
      id: 'remove',
      displayName: 'Remove',
      access: API.AccessEnum.AUTO_SEARCH_EDIT,
      icon: IconConstants.REMOVE,
      confirmation: {
        content:
          'Are you sure that you want to remove the auto search {{item.display_name}}?',
        approveCaption: 'Remove auto search',
        rejectCaption: `Don't remove`,
      },
      handler: handleRemove,
    },
  };

  return {
    moduleData: AutoSearchActionModule,
    actions,
  };
};

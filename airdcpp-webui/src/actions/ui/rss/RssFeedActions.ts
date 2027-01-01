import { NavigateFunction } from 'react-router';

import IconConstants from '@/constants/IconConstants';
import RssConstants from '@/constants/RssConstants';
import { refreshRssFeed } from '@/services/api/RssApi';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const FEEDS_URL = '/rss/feeds';

// Initial values for the dialog
export interface NewRssFeedState {
  source?: Partial<API.RssFeed>;
}

export const openRssFeedDialog = (
  source: NewRssFeedState['source'],
  navigate: NavigateFunction,
) => {
  const state: NewRssFeedState = { source };
  navigate(`${FEEDS_URL}/edit`, { state });
};

type Handler = UI.ActionHandler<API.RssFeed>;

const hasFilters: UI.ActionFilter<API.RssFeed> = ({ itemData }) =>
  !!itemData.filters.length;

const handleCreate: UI.ActionHandler<void> = ({ navigate }) =>
  openRssFeedDialog(undefined, navigate);

const handleEdit: Handler = ({ itemData, navigate }) =>
  navigate(`${FEEDS_URL}/edit/${itemData.id}`);

const handleEditFilters: Handler = ({ itemData, navigate }) =>
  navigate(`${FEEDS_URL}/filters/${itemData.id}`);

const handleRefresh: Handler = ({ itemData, socket }) => refreshRssFeed(itemData, socket);

const handleMatchFilters: Handler = ({ itemData, socket }) =>
  socket.post(`${RssConstants.FEEDS_URL}/${itemData.id}/match_filters`);

const handleClear: Handler = ({ itemData, socket }) =>
  socket.delete(`${RssConstants.FEEDS_URL}/${itemData.id}/entries`);

const handleRemove: Handler = ({ itemData, socket }) =>
  socket.delete(`${RssConstants.FEEDS_URL}/${itemData.id}`);

export const RssFeedActionModule = {
  moduleId: UI.Modules.RSS,
  subId: 'feed',
};

export const RssFeedCreateAction = {
  id: 'create',
  displayName: 'Add feed',
  access: API.AccessEnum.RSS_EDIT,
  icon: IconConstants.CREATE,
  handler: handleCreate,
};

const RssFeedActions: UI.ActionListType<API.RssFeed> = {
  refresh: {
    id: 'refresh',
    displayName: 'Refresh now',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.REFRESH_COLORED,
    handler: handleRefresh,
  },
  divider1: null,
  edit: {
    id: 'edit',
    displayName: 'Edit',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.EDIT,
    handler: handleEdit,
  },
  editFilters: {
    id: 'editFilters',
    displayName: 'Edit filters',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.FILTER,
    handler: handleEditFilters,
  },
  matchFilters: {
    id: 'matchFilters',
    displayName: 'Apply filters to existing entries',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.PLAY,
    filter: hasFilters,
    handler: handleMatchFilters,
  },
  divider2: null,
  clear: {
    id: 'clear',
    displayName: 'Clear entries',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.CLEAR,
    confirmation: {
      content:
        // eslint-disable-next-line max-len
        'Are you sure that you want to clear the entries of the feed {{item.name}}? The ones that are still in the feed will be added again with the next update, and the filters are applied to them as if they were new.',
      approveCaption: 'Clear entries',
      rejectCaption: `Don't clear`,
    },
    handler: handleClear,
  },
  remove: {
    id: 'remove',
    displayName: 'Remove',
    access: API.AccessEnum.RSS_EDIT,
    icon: IconConstants.REMOVE,
    confirmation: {
      content: 'Are you sure that you want to remove the feed {{item.name}}?',
      approveCaption: 'Remove feed',
      rejectCaption: `Don't remove`,
    },
    handler: handleRemove,
  },
};

export const RssFeedActionMenu = {
  moduleData: RssFeedActionModule,
  actions: RssFeedActions,
};

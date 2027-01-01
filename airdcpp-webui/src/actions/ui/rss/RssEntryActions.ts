import { decode } from 'he';

import { openAutoSearchDialog } from '@/actions/ui/auto-search';
import IconConstants from '@/constants/IconConstants';
import { searchStringForeground } from '@/utils/SearchUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

type Handler = UI.ActionHandler<API.RssEntry>;

// The titles may contain HTML entities
export const formatRssTitle = (title: string) => decode(title);

// The links come from the feeds, don't allow running scripts
const hasLink: UI.ActionFilter<API.RssEntry> = ({ itemData }) =>
  /^https?:\/\//i.test(itemData.link);

const handleOpenLink: Handler = ({ itemData }) => {
  window.open(itemData.link, '_blank', 'noopener,noreferrer');
};

const handleSearch: Handler = ({ itemData, location, navigate }) =>
  searchStringForeground(formatRssTitle(itemData.title), location, navigate);

const handleAddAutoSearch: Handler = ({ itemData, location, navigate }) =>
  openAutoSearchDialog(
    {
      search_string: formatRssTitle(itemData.title),
      file_type: { id: 'directory', str: '' },
      remove_after_hit: true,
    },
    location,
    navigate,
  );

const RssEntryActions: UI.ActionListType<API.RssEntry> = {
  openLink: {
    id: 'openLink',
    displayName: 'Open link',
    icon: IconConstants.EXTERNAL,
    filter: hasLink,
    handler: handleOpenLink,
  },
  search: {
    id: 'search',
    displayName: 'Search',
    access: API.AccessEnum.SEARCH,
    icon: IconConstants.SEARCH,
    handler: handleSearch,
  },
  addAutoSearch: {
    id: 'addAutoSearch',
    displayName: 'Add to auto search',
    access: API.AccessEnum.AUTO_SEARCH_EDIT,
    icon: IconConstants.AUTO_SEARCH,
    handler: handleAddAutoSearch,
  },
};

export const RssEntryActionMenu = {
  moduleData: {
    moduleId: UI.Modules.RSS,
  },
  actions: RssEntryActions,
};

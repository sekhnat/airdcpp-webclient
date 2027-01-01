import { APISocket } from '@/services/SocketService';
import RssConstants from '@/constants/RssConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import RSS from './components/RSS';

export const RSSWidgetInfo = {
  typeId: 'rss',
  component: RSS,
  access: API.AccessEnum.RSS_VIEW,
  name: 'RSS feed',
  nameKey: 'rssFeed',
  icon: 'orange rss',
  formSettings: [
    {
      key: 'feed_id',
      title: 'Feed',
      type: API.SettingTypeEnum.STRING,
      optional: true,
      help: 'Feeds can be added on the RSS feeds page',
      default_value: null,
    },
  ],
  selectOptionsGetter: async (socket: APISocket) => {
    const feeds = await socket.get<API.RssFeed[]>(RssConstants.FEEDS_URL);
    return {
      feed_id: {
        emptyCaption: 'All feeds',
        options: feeds
          .map(({ id, name }) => ({ id: String(id), name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
    };
  },
  size: {
    w: 3,
    h: 5,
    minW: 2,
    minH: 3,
  },
} as UI.Widget;

export interface Settings {
  // All feeds are shown if this isn't set
  feed_id?: string | null;

  // Address of the feed in widgets that were created before the feeds were handled by the application
  feed_url?: string;
}

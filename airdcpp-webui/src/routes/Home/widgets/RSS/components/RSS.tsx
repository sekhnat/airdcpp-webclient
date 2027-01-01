import * as React from 'react';

import { useNavigate } from 'react-router';

import { openRssFeedDialog } from '@/actions/ui/rss';
import Button from '@/components/semantic/Button';
import Message from '@/components/semantic/Message';
import IconConstants from '@/constants/IconConstants';
import RssConstants from '@/constants/RssConstants';
import { useSession } from '@/context/AppStoreContext';
import { useSocket } from '@/context/SocketContext';
import DataProviderDecorator from '@/decorators/DataProviderDecorator';
import { refreshRssFeed } from '@/services/api/RssApi';
import { loadWidgetSettings } from '@/routes/Home/widgets/WidgetUtils';
import { hasAccess } from '@/utils/AuthUtils';
import { runBackgroundSocketAction } from '@/utils/ActionUtils';

import Entry from './Entry';
import Footer from './Footer';
import { Settings } from '../';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import '../style.css';

const MAX_ENTRIES = 50;

export type RSSProps = UI.WidgetProps<Settings>;

const getNewFeedName = (componentId: string, url: string) => {
  const { name } = loadWidgetSettings(componentId);
  return name || url.replace(/^https?:\/\//, '').split('/')[0];
};

const isSingleFeed = ({ feed_id, feed_url }: Settings) => !!feed_id || !!feed_url;

interface FeedProps {
  // Undefined if all feeds are shown
  feed?: API.RssFeed;
  widgetT: UI.ModuleTranslator;
}

interface EntriesDataProps {
  entries: API.RssEntry[];
}

const Entries: React.FC<FeedProps & EntriesDataProps> = ({ feed, entries, widgetT }) => {
  const socket = useSocket();
  const session = useSession();

  const handleUpdate = () => {
    runBackgroundSocketAction(() => refreshRssFeed(feed!, socket), widgetT.plainT);
  };

  const canUpdate = !!feed && hasAccess(session, API.AccessEnum.RSS_EDIT);
  return (
    <div className="rss-container">
      {!!feed?.last_error && <Message description={feed.last_error} />}
      <div className="ui divided list rss" role="list">
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} showFeed={!feed} />
        ))}
      </div>
      {!!feed && (
        <Footer
          lastUpdated={feed.last_update}
          handleUpdate={canUpdate ? handleUpdate : undefined}
          widgetT={widgetT}
        />
      )}
    </div>
  );
};

const EntriesDecorated = DataProviderDecorator<FeedProps, EntriesDataProps>(Entries, {
  urls: {
    entries: ({ feed }, socket) =>
      socket.get(
        feed
          ? `${RssConstants.FEEDS_URL}/${feed.id}/entries/${MAX_ENTRIES}`
          : `${RssConstants.ENTRIES_URL}/${MAX_ENTRIES}`,
      ),
  },
  onSocketConnected: (addSocketListener, { refetchData, props }) => {
    addSocketListener<API.RssFeed>(
      RssConstants.MODULE_URL,
      RssConstants.FEED_UPDATED,
      ({ id }) => {
        if (!props.feed || props.feed.id === id) {
          refetchData();
        }
      },
    );
  },
  loaderText: null,
});

interface DataProps {
  feeds: API.RssFeed[];
}

const RSS: React.FC<RSSProps & DataProps> = ({
  settings,
  feeds,
  widgetT,
  componentId,
}) => {
  const navigate = useNavigate();
  const session = useSession();

  const { feed_id, feed_url } = settings;
  const feed = feeds.find(({ id, url }) =>
    feed_id ? String(id) === feed_id : url === feed_url,
  );

  if (feed || (!isSingleFeed(settings) && feeds.length)) {
    return <EntriesDecorated key={feed?.id ?? 'all'} feed={feed} widgetT={widgetT} />;
  }

  const getDescription = () => {
    if (feed_id) {
      return widgetT.translate('The feed has been removed');
    }

    return feed_url
      ? widgetT.t('addFeedHelp', {
          defaultValue: 'Add the feed {{url}} to see its entries here',
          replace: { url: feed_url },
        })
      : widgetT.translate('No feeds have been added');
  };

  const handleAdd = () => {
    openRssFeedDialog(
      feed_url
        ? { name: getNewFeedName(componentId, feed_url), url: feed_url }
        : undefined,
      navigate,
    );
  };

  return (
    <div>
      <p>{getDescription()}</p>
      {!feed_id && hasAccess(session, API.AccessEnum.RSS_EDIT) && (
        <Button
          icon={IconConstants.CREATE}
          caption={widgetT.translate('Add feed')}
          onClick={handleAdd}
        />
      )}
    </div>
  );
};

export default DataProviderDecorator<RSSProps, DataProps>(RSS, {
  urls: {
    feeds: RssConstants.FEEDS_URL,
  },
  onSocketConnected: (addSocketListener, { refetchData }) => {
    const { MODULE_URL, FEED_ADDED, FEED_UPDATED, FEED_REMOVED } = RssConstants;
    for (const event of [FEED_ADDED, FEED_UPDATED, FEED_REMOVED]) {
      addSocketListener(MODULE_URL, event, () => refetchData());
    }
  },
});

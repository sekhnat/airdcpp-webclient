import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';

import RssConstants from '@/constants/RssConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import {
  RssEntryListResponse,
  RssEntryQueuedResponse,
  RssFeedListResponse,
  RssFeedReleasesResponse,
} from '@/tests/mocks/api/rss';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { installRssWidgetMocks } from '@/tests/mocks/mock-widget';
import { renderDataRoutes } from '@/tests/render/test-renderers';
import { getModuleT } from '@/utils/TranslationUtils';

import { Settings } from '../';
import RSS from '../components/RSS';

describe('RSS widget', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderWidget = async (
    settings: Settings,
    feeds = RssFeedListResponse,
    permissions = [API.AccessEnum.ADMIN],
  ) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    installRssWidgetMocks(server, feeds);

    const onGetAll = vi.fn();
    server.addRequestHandler(
      'GET',
      `${RssConstants.ENTRIES_URL}/50`,
      RssEntryListResponse,
      onGetAll,
    );

    const feedUrl = `${RssConstants.FEEDS_URL}/${RssFeedReleasesResponse.id}`;
    const onGetFeed = vi.fn();
    server.addRequestHandler(
      'GET',
      `${feedUrl}/entries/50`,
      [RssEntryQueuedResponse],
      onGetFeed,
    );

    const onRefresh = vi.fn();
    server.addRequestHandler('POST', `${feedUrl}/refresh`, undefined, onRefresh);

    const RssWidgetTest = () => {
      const { t } = useTranslation();
      return (
        <RSS
          settings={settings}
          componentId="rss_test"
          widgetT={getModuleT(t, ['widgets', 'rss'])}
          rootWidgetT={getModuleT(t, 'widgets')}
        />
      );
    };

    const routes = [
      { path: '/home', Component: RssWidgetTest },
      { path: '/rss/*', Component: () => <div>RSS page</div> },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/home'] },
    });

    return {
      ...renderData,
      onGetAll,
      onGetFeed,
      onRefresh,
      userEvent: setupUserEvent(),
    };
  };

  test('should show the entries of all feeds', async () => {
    const { findByText, findAllByText, onGetAll } = await renderWidget({ feed_id: null });
    await findByText(RssEntryQueuedResponse.title);
    await findByText('What’s new');
    expect(await findAllByText(/\(Releases\)/)).toHaveLength(2);
    expect(onGetAll).toHaveBeenCalledTimes(1);
  });

  test('should show a single feed', async () => {
    const { container, findByText, onGetFeed, onRefresh, userEvent } = await renderWidget(
      {
        feed_id: String(RssFeedReleasesResponse.id),
      },
    );
    await findByText(RssEntryQueuedResponse.title);
    expect(onGetFeed).toHaveBeenCalledTimes(1);

    await userEvent.click(container.querySelector('.refresh.icon')!);
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  test('should find the feed of old widgets by address', async () => {
    const { findByText, onGetFeed } = await renderWidget({
      feed_url: RssFeedReleasesResponse.url,
    });
    await findByText(RssEntryQueuedResponse.title);
    expect(onGetFeed).toHaveBeenCalledTimes(1);
  });

  test('should offer adding the feed of old widgets', async () => {
    const url = 'https://airdcpp-web.github.io/feed.xml';
    const { findByRole, findByText, router, userEvent } = await renderWidget({
      feed_url: url,
    });

    await findByText(`Add the feed ${url} to see its entries here`);
    await userEvent.click(await findByRole('button', { name: 'Add feed' }));
    await findByText('RSS page');
    expect(router.state.location.pathname).toEqual('/rss/feeds/edit');
    expect(router.state.location.state).toEqual({
      source: { name: 'airdcpp-web.github.io', url },
    });
  });

  test('should handle removed feeds', async () => {
    const { findByText } = await renderWidget({ feed_id: '12345' });
    await findByText('The feed has been removed');
  });

  test('should not offer adding feeds without permission', async () => {
    const { findByText, queryByRole } = await renderWidget(
      {},
      [],
      [API.AccessEnum.RSS_VIEW],
    );
    await findByText('No feeds have been added');
    expect(queryByRole('button')).toBeNull();
  });
});

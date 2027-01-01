import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { useLocation } from 'react-router';

import * as API from '@/types/api';

import { LocalSettings } from '@/constants/LocalSettingConstants';
import SearchConstants from '@/constants/SearchConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import SearchSpy from '../components/SearchSpy';

const TTH = 'MIPXGSYNMH4AMQ5LDHRLTRXNZWOMVKYYLRVDJBQ';

const createSearch = (
  pattern: string,
  hits = 0,
  file_type: API.IncomingSearchQuery['file_type'] = 'any',
): API.IncomingSearch => ({
  results: new Array(hits).fill({}),
  query: {
    pattern,
    file_type,
    extensions: [],
    excluded: [],
  },
});

describe('Search spy', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLayout = async () => {
    const commonData = await initCommonDataMocks(server);
    commonData.appStore
      .getState()
      .settings.setValue(LocalSettings.SEARCH_SPY_IGNORE_TTH, false);

    const addListener = vi.spyOn(commonData.socket, 'addListener');
    const incomingSearch = server.addSubscriptionHandler(
      SearchConstants.MODULE_URL,
      SearchConstants.INCOMING_SEARCH,
    );

    const SearchPage = () => <div>{`Searching ${useLocation().state.searchString}`}</div>;

    const routes = [
      {
        path: '/search-spy/*',
        Component: SearchSpy,
      },
      {
        path: '/search',
        Component: SearchPage,
      },
    ];

    const renderData = renderDataRoutes(routes, commonData, {
      routerProps: { initialEntries: ['/search-spy'] },
      viewType: VIEW_FIXED_HEIGHT,
    });

    // Searches can't be received before the listener has been added
    await waitFor(() => expect(addListener).toHaveBeenCalledTimes(1));
    await addListener.mock.results[0].value;
    return { ...renderData, incomingSearch, userEvent: setupUserEvent() };
  };

  const getPatterns = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('td.pattern')).map((c) => c.textContent);

  test('should collect searches', async () => {
    const { incomingSearch, findByText, findByRole, container, userEvent } =
      await renderLayout();
    await findByText('Waiting for incoming searches');

    incomingSearch.fire(createSearch('alpha', 2));
    incomingSearch.fire(createSearch('beta'));
    incomingSearch.fire(createSearch('beta'));
    incomingSearch.fire(createSearch(TTH, 1, 'tth'));

    // Most popular ones first
    await waitFor(
      () => expect(getPatterns(container)).toEqual(['beta', 'alpha', `TTH: ${TTH}`]),
      { timeout: 3000 },
    );
    await findByText('50.0 %');

    await userEvent.click(await findByRole('button', { name: 'Search string' }));
    expect(getPatterns(container)).toEqual(['alpha', 'beta', `TTH: ${TTH}`]);

    await userEvent.click(await findByRole('button', { name: 'Clear' }));
    await findByText('Waiting for incoming searches');
  });

  test('should ignore TTH searches', async () => {
    const { incomingSearch, container, findByText, userEvent } = await renderLayout();

    await userEvent.click(await findByText('Ignore TTH searches'));

    incomingSearch.fire(createSearch(TTH, 1, 'tth'));
    incomingSearch.fire(createSearch('alpha'));
    await waitFor(() => expect(getPatterns(container)).toEqual(['alpha']), {
      timeout: 3000,
    });
    await findByText('0.0 %');
  });

  test('should search for the selected item', async () => {
    const { incomingSearch, findByRole, findByText, userEvent } = await renderLayout();

    incomingSearch.fire(createSearch(TTH, 0, 'tth'));
    await userEvent.click(
      await findByRole('button', { name: `TTH: ${TTH}` }, { timeout: 3000 }),
    );
    await findByText(`Searching ${TTH}`);
  });
});

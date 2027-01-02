import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';

import LogConstants from '@/constants/LogConstants';
import { setupUserEvent } from '@/tests/helpers/test-form-helpers';
import { clickButton } from '@/tests/helpers/test-helpers';
import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { VIEW_FIXED_HEIGHT } from '@/tests/render/test-containers';
import { renderDataRoutes } from '@/tests/render/test-renderers';

import Logs from '../components/Logs';

const Files = [
  { path: 'old.log', size: 100, time_modified: 1700000000 },
  { path: 'PM/January/friend.log', size: 3000, time_modified: 1750000000 },
];

const OLDER_END = 1000;

describe('Logs', () => {
  let server: MockServer;

  beforeEach(() => {
    server = getMockServer();
  });

  afterEach(() => {
    server.stop();
  });

  const renderLogs = async (path = '/logs') => {
    const commonData = await initCommonDataMocks(server);
    server.addRequestHandler('GET', LogConstants.FILES_URL, Files);

    const onRead = vi.fn();
    server.addRequestHandler(
      'POST',
      LogConstants.READ_URL,
      ({ data }: { data?: object }) => {
        const { end } = data as { end?: number };
        const content =
          end === undefined
            ? { text: 'newest <b>line</b>\n', start: OLDER_END, end: 3000, size: 3000 }
            : { text: `older line ${end}\n`, start: 0, end, size: 3000 };
        return { code: 200, data: content };
      },
      onRead,
    );

    const onSearch = vi.fn();
    server.addRequestHandler(
      'POST',
      LogConstants.SEARCH_URL,
      { lines: [{ text: 'found line', end: 500 }], incomplete: false },
      onSearch,
    );

    const renderData = renderDataRoutes(
      [{ path: '/logs/*', Component: Logs }],
      commonData,
      {
        routerProps: { initialEntries: [path] },
        viewType: VIEW_FIXED_HEIGHT,
      },
    );

    return { ...renderData, onRead, onSearch, userEvent: setupUserEvent() };
  };

  test('should list and open files', async () => {
    const renderData = await renderLogs();
    const { findByRole, findByText, findByPlaceholderText, queryByRole } = renderData;
    const { getAllByRole, getByRole, router, onRead, userEvent } = renderData;

    // The newest ones first
    await findByRole('button', { name: 'old.log' });
    expect(getAllByRole('listitem').map((node) => node.textContent)).toEqual([
      expect.stringMatching(/^PM\/January\/friend\.log/),
      expect.stringMatching(/^old\.log/),
    ]);

    await userEvent.type(await findByPlaceholderText('Filter...'), 'FRIEND');
    await waitFor(() => expect(queryByRole('button', { name: 'old.log' })).toBeNull());

    await userEvent.click(getByRole('button', { name: 'PM/January/friend.log' }));
    expect(router.state.location.search).toBe('?file=PM%2FJanuary%2Ffriend.log');

    // The content isn't parsed
    await findByText('newest <b>line</b>');
    expect(onRead.mock.calls[0][0].data).toEqual({ path: 'PM/January/friend.log' });

    await clickButton('Load older', getByRole);
    await findByText(`older line ${OLDER_END}`);
    await findByText('newest <b>line</b>');
    await waitFor(() => expect(queryByRole('button', { name: 'Load older' })).toBeNull());
  });

  test('should search', async () => {
    const renderData = await renderLogs('/logs?file=old.log');
    const { findByText, findByPlaceholderText, findByRole, queryByText } = renderData;
    const { getByRole, onRead, onSearch, userEvent } = renderData;

    await findByText('newest <b>line</b>');
    await userEvent.type(
      await findByPlaceholderText('Search from the file'),
      'found{Enter}',
    );
    await waitFor(() => expect(onSearch).toHaveBeenCalledTimes(1));
    expect(onSearch.mock.calls[0][0].data).toEqual({ path: 'old.log', text: 'found' });
    await findByText('1 matching lines');

    // Open the content around the line
    await userEvent.click(await findByRole('button', { name: 'found line' }));
    await findByText('older line 500');
    expect(queryByText('newest <b>line</b>')).toBeNull();
    expect(onRead.mock.calls[1][0].data).toEqual({ path: 'old.log', end: 500 });

    await clickButton('Show newest', getByRole);
    await findByText('newest <b>line</b>');
  });

  test('should show errors', async () => {
    server.addErrorHandler('POST', LogConstants.READ_URL, 'The file was not found', 404);
    const commonData = await initCommonDataMocks(server);
    server.addRequestHandler('GET', LogConstants.FILES_URL, []);

    const { findByText } = renderDataRoutes(
      [{ path: '/logs/*', Component: Logs }],
      commonData,
      { routerProps: { initialEntries: ['/logs?file=missing.log'] } },
    );

    await findByText(/The file was not found/);
    await findByText('No log files');
  });
});

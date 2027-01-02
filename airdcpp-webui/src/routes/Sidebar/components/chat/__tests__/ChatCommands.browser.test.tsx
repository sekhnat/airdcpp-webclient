import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { get } from 'lodash';

import { initCommonDataMocks } from '@/tests/mocks/mock-data-common';
import { getMockI18n } from '@/tests/mocks/mock-i18n';
import { getMockServer, MockServer } from '@/tests/mocks/mock-server';
import { HubADC1 } from '@/tests/mocks/api/hubs';
import { createFormatter } from '@/utils/Formatter';

import translations from '../../../../../../resources/locales/en/webui.main.json';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { handleChatCommand } from '../commands/ChatCommandHandler';
import { HubChatCommands } from '../commands/HubChatCommands';
import { PrivateChatCommands } from '../commands/PrivateChatCommands';

const GiB = 1024 ** 3;
const CID = 'CID123';

const HUB_URL = 'adcs://hub:1511';
const HubSession = {
  ...HubADC1,
  id: 7,
  hub_url: HUB_URL,
  identity: { name: 'Hub', description: 'Welcome' },
} as unknown as API.Hub;

const PrivateChatSession = {
  id: CID,
  user: { cid: CID, hub_url: HUB_URL, nicks: 'Bob', flags: [] },
  ccpm_state: { id: 'disconnected', str: '', encryption: null },
} as unknown as API.PrivateChat;

const ADMIN = [API.AccessEnum.ADMIN];

const SystemResources: API.SystemResources = {
  os: 'Linux 7',
  cpu: 'Test CPU',
  system_uptime: 2 * 86400 + 3 * 3600 + 4 * 60 + 5,
  memory_total: 32 * GiB,
  memory_available: 8 * GiB,
  process_memory: GiB,
  process_memory_peak: null,
  process_cpu_time: 65,
};

const TransferredBytes: API.TransferredBytes = {
  session_downloaded: GiB,
  session_uploaded: 2 * GiB,
  start_total_downloaded: GiB,
  start_total_uploaded: 3 * GiB,
};

const Volumes: API.DiskSpaceInfo[] = [
  { path: '/', free_space: GiB, total_space: 4 * GiB },
  { path: '/mnt/disk', free_space: 2 * GiB, total_space: 4 * GiB },
];

const Responses: Record<string, object> = {
  'GET system/resources': SystemResources,
  'GET transfers/transferred_bytes': TransferredBytes,
  'GET filesystem/volumes': Volumes,
};

describe('Chat commands', () => {
  let server: MockServer;

  beforeEach(() => {
    vi.stubGlobal('UI_VERSION', '1.2.3');
    server = getMockServer();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    server.stop();
  });

  const init = async ({
    session: chatSession = HubSession as UI.SessionItemBase,
    commands = HubChatCommands,
    permissions = ADMIN,
  } = {}) => {
    const commonData = await initCommonDataMocks(server, { permissions });
    const chatApi = {
      sendChatMessage: vi.fn(),
      sendStatusMessage: vi.fn(),
      fetchMessages: vi.fn(),
      setRead: vi.fn(),
      removeSession: vi.fn(),
    };
    const navigate = vi.fn();

    const run = (text: string) => {
      const i18n = getMockI18n();
      return handleChatCommand(text, {
        chatApi,
        chatCommands: commands,
        chatSession,
        hubUrl: undefined,
        t: i18n.t,
        socket: commonData.socket,
        session: commonData.session,
        formatter: createFormatter(i18n),
        location: { pathname: '/', search: '', hash: '', state: null, key: '' },
        navigate,
        sessionStore: commonData.sessionStore.getState(),
        appStore: commonData.appStore.getState(),
      });
    };

    // Private message for the user
    const getMessage = async () => {
      await waitFor(() => expect(chatApi.sendStatusMessage).toHaveBeenCalledTimes(1));
      const message = chatApi.sendStatusMessage.mock.calls[0][2];
      expect(message).toMatchObject({ type: 'private', owner: 'session:4' });
      return message as API.OutgoingChatStatusMessage;
    };

    // Returns a function that will be called with the sent data
    const mockRequest = (method: string, path: string, response?: object) => {
      const handler = vi.fn();
      server.addRequestHandler(method, path, response, (request: any) =>
        handler(request.data),
      );
      return handler;
    };

    Object.entries(Responses).forEach(([key, response]) => {
      const [method, path] = key.split(' ');
      mockRequest(method, path, response);
    });

    return { ...commonData, chatApi, navigate, run, getMessage, mockRequest };
  };

  const PrivateChat = {
    session: PrivateChatSession as UI.SessionItemBase,
    commands: PrivateChatCommands,
  };

  const User = (nick: string) => ({
    cid: `${nick}-cid`,
    nick,
    hub_url: HUB_URL,
    flags: [],
  });

  // The names and aliases must be unique
  test.each([
    ['hubs', HubChatCommands],
    ['private chats', PrivateChatCommands],
  ])('should have valid commands for %s', (_, commands) => {
    const names = commands.flatMap(({ name, aliases = [] }) => [name, ...aliases]);
    expect(names).toHaveLength(new Set(names).size);
    expect(names.every((name) => /^[a-z]+$/.test(name))).toBe(true);
  });

  test('should leave messages and unknown commands for others', async () => {
    const { run, chatApi } = await init();

    expect(run('hello')).toBe(false);
    expect(run(' /clear')).toBe(false);
    expect(run('/unknown')).toBe(false);
    expect(run('/')).toBe(false);
    expect(chatApi.sendStatusMessage).not.toHaveBeenCalled();
  });

  test('should show only allowed commands in the help', async () => {
    const { run, getMessage } = await init({
      permissions: [API.AccessEnum.HUBS_VIEW, API.AccessEnum.TRANSFERS],
    });

    // The extensions will show their own help
    expect(run('/HELP')).toBe(false);
    const { text } = await getMessage();
    expect(text).toMatchSnapshot();
  });

  test('should translate the help', async () => {
    const { run, getMessage } = await init(PrivateChat);
    const translate = vi.spyOn(getMockI18n(), 't');
    run('/help');
    await getMessage();

    // All texts should exist in the translations
    const keys = translate.mock.calls.map(([key]) => key as string);
    const missing = keys.filter((key) => !get(translations, key));
    expect(keys.length).toBeGreaterThan(30);
    expect(missing).toEqual([]);
  });

  test('should check permissions', async () => {
    const { run, getMessage, chatApi } = await init({
      permissions: [API.AccessEnum.HUBS_VIEW],
    });

    expect(run('/refresh')).toBe(true);
    expect(await getMessage()).toMatchObject({
      severity: 'error',
      text: `You don't have the permission to use the command /refresh`,
    });
    expect(chatApi.sendChatMessage).not.toHaveBeenCalled();
  });

  test.each([
    ['/me', '/me <message>'],
    ['/search ', '/search <text>'],
    ['/pm', '/pm <nick> [message]'],
    ['/getlist', '/getlist <nick>'],
    ['/grant', '/grant <nick>'],
    ['/join', '/join <address>'],
    ['/whois', '/whois <ip>'],
    ['/slots', '/slots <number>'],
    ['/log x', '/log [status|system|downloads|uploads]'],
  ])('should show the usage for %s', async (text, usage) => {
    const { run, getMessage } = await init();
    expect(run(text)).toBe(true);
    expect(await getMessage()).toMatchObject({
      severity: 'error',
      text: `Usage: ${usage}`,
    });
  });

  test('should show errors from the API', async () => {
    const { run, getMessage } = await init();
    server.addErrorHandler('POST', 'share/refresh/virtual', 'Not found', 400);
    run('/refresh Missing');
    expect(await getMessage()).toMatchObject({
      severity: 'error',
      text: 'Failed to refresh Missing: Not found',
    });
  });

  describe('results', () => {
    test.each([
      ['/ratio', 'Ratio: 2.50 | Uploaded: 5.00 GiB | Downloaded: 2.00 GiB'],
      ['/R', 'Ratio: 2.50 | Uploaded: 5.00 GiB | Downloaded: 2.00 GiB'],
      ['/df', 'Disk space (free / total): 3.00 GiB / 8.00 GiB'],
      ['/dfs', 'Disk space (free / total): 3.00 GiB / 8.00 GiB'],
    ])('should be private for %s', async (text, result) => {
      const { run, getMessage, chatApi } = await init();
      run(text);
      expect(await getMessage()).toMatchObject({ severity: 'info', text: result });
      expect(chatApi.sendChatMessage).not.toHaveBeenCalled();
    });

    test.each(['/ratio pub', '/df PUB', '/uptime pub', '/stats pub', '/prvstats pub'])(
      'should be public for %s',
      async (text) => {
        const { run, chatApi } = await init();
        run(text);
        await waitFor(() => expect(chatApi.sendChatMessage).toHaveBeenCalledTimes(1));
        expect(chatApi.sendStatusMessage).not.toHaveBeenCalled();
      },
    );

    test.each(['/info pub', '/disks pub', '/speed pub', '/version pub'])(
      'should be always private for %s',
      async (text) => {
        const { run, getMessage, mockRequest, chatApi } = await init();
        mockRequest('GET', 'transfers/stats', { speed_down: 0, speed_up: 0 });
        run(text);
        expect(await getMessage()).toMatchObject({ severity: 'info' });
        expect(chatApi.sendChatMessage).not.toHaveBeenCalled();
      },
    );

    test('should show system information', async () => {
      const { run, getMessage, session } = await init();
      session.system_info.client_started = Date.now() / 1000 - 3600;
      run('/stats');
      const { text } = await getMessage();
      expect(text).toContain('Uptime: 01:00:0');
      expect(text).toContain('Processor time: 00:01:05');
      expect(text).toContain('Memory usage (current / peak): 1.00 GiB / -');
      expect(text).toContain('System uptime: 2 d 03:04:05');
      expect(text).toContain('Processor: Test CPU');
    });

    test('should list disks', async () => {
      const { run, getMessage } = await init();
      run('/di');
      expect((await getMessage()).text).toMatchSnapshot();
    });

    test('should show connectivity', async () => {
      const { run, getMessage, mockRequest } = await init();
      mockRequest('GET', 'connectivity/status', {
        status_v4: {
          auto_detect: true,
          enabled: true,
          text: 'Active mode',
          bind_address: '0.0.0.0',
          external_ip: '1.2.3.4',
        },
        status_v6: { auto_detect: false, enabled: false, text: 'Disabled' },
        tcp_port: 1,
        tls_port: 2,
        udp_port: 3,
      });
      run('/conn');
      expect((await getMessage()).text).toMatchSnapshot();
    });

    test('should show statistics', async () => {
      const { run, chatApi, mockRequest } = await init();
      mockRequest('GET', 'hubs/stats', {
        total_users: 10,
        total_share: 8 * GiB,
        unique_users: 8,
        adc_users: 6,
        nmdc_users: 4,
        active_users: 4,
        operators: 1,
        bots: 2,
        hidden_users: 0,
        adc_down_per_user: 125000,
        adc_up_per_user: 0,
        nmdc_speed_per_user: 0,
        clients: [{ name: 'AirDC++', count: 6 }],
      });
      mockRequest('GET', 'share/stats', {
        total_file_count: 30,
        total_directory_count: 4,
        total_size: 4 * GiB,
        unique_file_count: 15,
        lower_case_file_count: 3,
        average_name_length: 12.345,
        total_name_size: 2048,
        average_file_age: 86400 * 3,
        profile_count: 2,
        root_count: 3,
        total_searches: 100,
        total_searches_per_second: 1.25,
        auto_searches: 5,
        tth_searches: 60,
        unfiltered_recursive_searches_per_second: 1,
        filtered_searches: 30,
        recursive_searches: 40,
        recursive_searches_responded: 5,
        average_match_ms: 3,
        average_search_token_count: 2,
        average_search_token_length: 6,
      });
      mockRequest('GET', 'hash/database_stats', { text: '\r\nTotal entries: 5\r\n' });

      const messages = () =>
        chatApi.sendStatusMessage.mock.calls.map(([, , { text }]) => text);
      run('/clientstats');
      await waitFor(() => expect(messages()).toHaveLength(1));
      run('/sharestats');
      await waitFor(() => expect(messages()).toHaveLength(2));
      run('/dbstats');
      await waitFor(() => expect(messages()).toHaveLength(3));
      expect(messages()[2]).toBe('Total entries: 5');
      expect(messages().slice(0, 2)).toMatchSnapshot();
    });

    test('should handle missing statistics', async () => {
      const { run, getMessage, mockRequest } = await init();
      mockRequest('GET', 'hubs/stats');
      run('/clientstats');
      expect((await getMessage()).text).toBe('There are no users in the hubs');
    });
  });

  describe('settings', () => {
    test.each([
      ['/extraslots 3', { upload_minislots: 3 }, 'Extra slots for small files: 3'],
      [
        '/smallfilesize 64',
        { upload_minislot_size: 64 },
        'Maximum size of small files: 64 KiB',
      ],
    ])('should save %s', async (text, settings, message) => {
      const { run, getMessage, mockRequest } = await init();
      const onSave = mockRequest('POST', 'settings/set');
      run(text);
      expect((await getMessage()).text).toBe(message);
      expect(onSave).toHaveBeenCalledWith(settings);
    });

    test.each([
      [false, /^Upload slots: 5$/],
      [true, /^Upload slots: 5\nThis has no effect/],
    ])('should save slots (automatic limits: %s)', async (automatic, message) => {
      const { run, getMessage, mockRequest } = await init();
      const onSave = mockRequest('POST', 'settings/set');
      mockRequest('POST', 'settings/get', { upload_auto_limits: automatic });
      run('/slots 5');
      expect((await getMessage()).text).toMatch(message);
      expect(onSave).toHaveBeenCalledWith({ upload_slots: 5 });
    });

    test.each([
      ['/upload 100', { limit_up: 100 }, 'Upload limit: 100 KiB/s'],
      ['/download 0', { limit_down: 0 }, 'Download limit: Disabled'],
    ])('should save %s', async (text, limits, message) => {
      const { run, getMessage, mockRequest } = await init();
      const onSave = mockRequest('POST', 'transfers/limits');
      run(text);
      expect((await getMessage()).text).toBe(message);
      expect(onSave).toHaveBeenCalledWith(limits);
    });

    test.each([
      ['/slots 0', 'Enter a number between 1 and 250'],
      ['/slots 1x', 'Enter a number between 1 and 250'],
      ['/upload -1', 'Enter a number between 0 and 1048576'],
      ['/smallfilesize 63', 'Enter a number of at least 64'],
    ])('should refuse %s', async (text, message) => {
      const { run, getMessage } = await init();
      run(text);
      expect(await getMessage()).toMatchObject({ severity: 'error', text: message });
    });
  });

  describe('requests', () => {
    test.each([
      ['/refresh', 'POST', 'share/refresh', { incoming: false, priority: 'manual' }],
      [
        '/refresh Incoming',
        'POST',
        'share/refresh',
        { incoming: true, priority: 'manual' },
      ],
      ['/refresh My files/a', 'POST', 'share/refresh/virtual', { path: '/My files/a/' }],
      ['/optimizedb', 'POST', 'hash/optimize_database', { verify: false }],
      ['/verifydb', 'POST', 'hash/optimize_database', { verify: true }],
      ['/calcprio', 'POST', 'queue/bundles/calculate_priorities', undefined],
      ['/showjoins', 'PATCH', 'hubs/7', { show_joins: false }],
      ['/favshowjoins', 'PATCH', 'hubs/7', { fav_show_joins: true }],
      ['/favorite', 'POST', 'hubs/7/favorite', undefined],
    ])('should handle %s', async (text, method, path, data) => {
      const { run, getMessage, mockRequest } = await init();
      const onRequest = mockRequest(method, path);
      run(text);
      expect(await getMessage()).toMatchObject({ severity: 'info' });
      expect(onRequest.mock.calls).toEqual([[data]]);
    });

    test.each([
      ['off', true, 'Away mode was enabled'],
      ['manual', false, 'Away mode was disabled'],
      ['idle', false, 'Away mode was disabled'],
    ])('should change away mode from %s', async (id, away, message) => {
      const { run, getMessage, mockRequest } = await init();
      mockRequest('GET', 'system/away', { id });
      const onSave = mockRequest('POST', 'system/away');
      run('/away');
      expect((await getMessage()).text).toBe(message);
      expect(onSave).toHaveBeenCalledWith({ away });
    });

    test.each([
      ['/log', { type: 'hub', hub_url: HUB_URL }],
      ['/log STATUS', { type: 'hub_status', hub_url: HUB_URL }],
      ['/log downloads', { type: 'downloads' }],
    ])('should open the log with %s', async (text, data) => {
      const { run, navigate, mockRequest } = await init();
      const onFind = mockRequest('POST', 'logs/find', { path: 'a b.log' });
      run(text);
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/logs?file=a%20b.log'));
      expect(onFind).toHaveBeenCalledWith(data);
    });

    test('should search, clear, close and send messages in third person', async () => {
      const { run, navigate, chatApi, mockRequest, sessionStore } = await init();
      const onClear = mockRequest('DELETE', 'hubs/7/messages');

      run('/search  some file ');
      await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
      expect(navigate.mock.calls[0]).toMatchObject([
        '/search',
        { state: { searchString: 'some file' } },
      ]);

      // Private messages should be removed as well
      const { messages } = sessionStore.getState().hubs;
      messages.addStatusMessage({ id: 1, type: 'private' } as API.StatusMessage, 7);
      const getMessages = () => sessionStore.getState().hubs.messages.messages.get(7);
      expect(getMessages()).toHaveLength(1);

      run('/cls');
      await waitFor(() => expect(onClear).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(getMessages()).toEqual([]));

      run('/close');
      expect(chatApi.removeSession).toHaveBeenCalledTimes(1);

      run('/me is here');
      expect(chatApi.sendChatMessage.mock.calls[0][2]).toEqual({
        text: 'is here',
        third_person: true,
      });
      expect(chatApi.sendStatusMessage).not.toHaveBeenCalled();
    });
  });

  describe('users', () => {
    const mockUsers = (
      mockRequest: Awaited<ReturnType<typeof init>>['mockRequest'],
      ...nicks: string[]
    ) => mockRequest('POST', 'users/search_nicks', nicks.map(User));

    test.each([
      ['/pm bob', 'bob-cid', undefined],
      ['/pm BOB hello  there', 'bob-cid', 'hello  there'],
      ['/pm Bobby hi', 'Bobby-cid', 'hi'],
      // Nick with spaces
      ['/pm bob the builder hi', 'bob the builder-cid', 'hi'],
    ])('should open private chats with %s', async (text, cid, message) => {
      const { run, navigate, mockRequest } = await init();
      const onFind = mockUsers(mockRequest, 'Bobby', 'bob', 'bob the builder', 'xbob');
      const onCreate = mockRequest('POST', 'private_chat', { id: cid });
      const onMessage = mockRequest('POST', `private_chat/${cid}/chat_message`);
      run(text);

      await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
      expect(navigate.mock.calls[0][0]).toBe(`/messages/session/${cid}`);
      expect(onFind.mock.calls[0][0]).toMatchObject({ hub_urls: [HUB_URL] });
      expect(onCreate).toHaveBeenCalledWith({ user: { cid, hub_url: HUB_URL } });

      if (message) {
        await waitFor(() => expect(onMessage).toHaveBeenCalledWith({ text: message }));
      } else {
        expect(onMessage).not.toHaveBeenCalled();
      }
    });

    test('should prefer the exact case', async () => {
      const { run, mockRequest } = await init();
      mockUsers(mockRequest, 'BOB', 'bob');
      const onGrant = mockRequest('POST', 'users/slots/bob-cid');
      run('/grant bob');
      await waitFor(() => expect(onGrant).toHaveBeenCalledTimes(1));
      expect(onGrant).toHaveBeenCalledWith({ hub_url: HUB_URL, duration: 600 });
    });

    test.each(['/pm bo hi', '/getlist bo', '/grant bo'])(
      'should handle missing users for %s',
      async (text) => {
        const { run, getMessage, mockRequest } = await init();
        mockUsers(mockRequest, 'bob');
        run(text);
        expect((await getMessage()).text).toContain('was not found in the hub');
      },
    );

    test('should open filelists', async () => {
      const { run, navigate, mockRequest } = await init();
      mockUsers(mockRequest, 'bob');
      mockRequest('POST', 'filelists', { id: 'bob-cid' });
      run('/getlist bob');
      await waitFor(() =>
        expect(navigate.mock.calls[0]?.[0]).toBe('/filelists/session/bob-cid'),
      );
    });
  });

  describe('hubs', () => {
    const initTopic = (description: string) =>
      init({
        session: {
          ...HubSession,
          identity: { name: 'Hub', description },
        } as UI.SessionItemBase,
      });

    test('should join hubs', async () => {
      const { run, navigate, mockRequest } = await init();
      const onJoin = mockRequest('POST', 'hubs', { id: 9 });
      run('/join adcs://other.hub:1511');
      await waitFor(() => expect(navigate.mock.calls[0]?.[0]).toBe('/hubs/session/9'));
      expect(onJoin).toHaveBeenCalledWith({ hub_url: 'adcs://other.hub:1511' });
    });

    test('should send the password only when requested', async () => {
      const { run, getMessage, mockRequest } = await init();
      const onPassword = mockRequest('POST', 'hubs/7/password');
      expect(run('/password secret')).toBe(true);
      expect((await getMessage()).text).toBe(`The hub isn't asking for a password`);
      expect(onPassword).not.toHaveBeenCalled();
    });

    test('should send the password', async () => {
      const { run, chatApi, mockRequest } = await init({
        session: {
          ...HubSession,
          connect_state: { id: 'password', str: '' },
        } as unknown as UI.SessionItemBase,
      });
      const onPassword = mockRequest('POST', 'hubs/7/password');
      expect(run('/password my secret')).toBe(true);
      await waitFor(() =>
        expect(onPassword).toHaveBeenCalledWith({ password: 'my secret' }),
      );
      expect(chatApi.sendChatMessage).not.toHaveBeenCalled();
      expect(chatApi.sendStatusMessage).not.toHaveBeenCalled();
    });

    test('should remove favorites', async () => {
      const { run, getMessage, mockRequest } = await init();
      mockRequest('GET', 'favorite_hubs/0/10000', [
        { id: 1, hub_url: 'adcs://other' },
        { id: 2, hub_url: HUB_URL },
      ]);
      const onRemove = mockRequest('DELETE', 'favorite_hubs/2');
      run('/removefav');
      expect((await getMessage()).text).toBe('The hub was removed from favorites');
      expect(onRemove).toHaveBeenCalledTimes(1);
    });

    test('should allow untrusted connections', async () => {
      const { run, mockRequest } = await init();
      const onConnect = mockRequest('POST', 'hubs/7/connect_untrusted');
      run('/allow');
      await waitFor(() => expect(onConnect).toHaveBeenCalledTimes(1));
    });

    test('should show the topic', async () => {
      const { run, getMessage } = await init();
      run('/topic');
      expect((await getMessage()).text).toBe('Welcome');
    });

    test('should open the link in the topic', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const { run, chatApi } = await initTopic('See https://example.com/a?b=1 now');
      run('/ctopic');
      await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
      expect(open).toHaveBeenCalledWith(
        'https://example.com/a?b=1',
        '_blank',
        'noopener,noreferrer',
      );
      expect(chatApi.sendStatusMessage).not.toHaveBeenCalled();
    });

    test('should list multiple links of the topic', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const { run, getMessage } = await initTopic(
        'http://a.com http://b.com http://a.com',
      );
      run('/ctopic');
      expect((await getMessage()).text).toBe('http://a.com\nhttp://b.com');
      expect(open).not.toHaveBeenCalled();
    });

    test.each([
      ['', `The hub doesn't have a topic`],
      ['Welcome javascript:alert(1)', 'There are no links in the topic of the hub'],
    ])('should handle the topic "%s" without links', async (topic, message) => {
      const { run, getMessage } = await initTopic(topic);
      run('/ctopic');
      expect(await getMessage()).toMatchObject({ severity: 'error', text: message });
    });

    test.each(['1.2.3.4', '2001:db8::1'])('should open whois for %s', async (ip) => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const { run } = await init();
      run(`/whois ${ip}`);
      await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
      expect(open.mock.calls[0][0]).toMatch(/^https:\/\/apps\.db\.ripe\.net\//);
      expect(open.mock.calls[0][0]).toContain(`&searchtext=${encodeURIComponent(ip)}`);
    });

    test('should refuse invalid addresses for whois', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const { run, getMessage } = await init();
      run('/whois bob&x=1');
      expect((await getMessage()).text).toBe('Enter a valid IP address');
      expect(open).not.toHaveBeenCalled();
    });
  });

  describe('private chats', () => {
    test.each([
      ['/direct', 'POST', `private_chat/${CID}/ccpm`, undefined],
      ['/encrypted', 'POST', `private_chat/${CID}/ccpm`, undefined],
      ['/grant', 'POST', `users/slots/${CID}`, { hub_url: HUB_URL, duration: 600 }],
      ['/fav', 'POST', 'favorite_users', { user: { cid: CID, hub_url: HUB_URL } }],
      [
        '/log',
        'POST',
        'logs/find',
        { type: 'user', user: { cid: CID, hub_url: HUB_URL } },
      ],
    ])('should handle %s', async (text, method, path, data) => {
      const { run, mockRequest } = await init(PrivateChat);
      const onRequest = mockRequest(method, path, { path: 'x' });
      run(text);
      await waitFor(() => expect(onRequest.mock.calls).toEqual([[data]]));
    });

    test('should disconnect', async () => {
      const { run, mockRequest } = await init({
        ...PrivateChat,
        session: {
          ...PrivateChatSession,
          ccpm_state: { id: 'connected' },
        } as unknown as UI.SessionItemBase,
      });
      const onDisconnect = mockRequest('DELETE', `private_chat/${CID}/ccpm`);
      run('/disconnect');
      await waitFor(() => expect(onDisconnect).toHaveBeenCalledTimes(1));
    });

    test('should not disconnect without a connection', async () => {
      const { run, getMessage } = await init(PrivateChat);
      run('/disconnect');
      expect((await getMessage()).text).toBe('There is no direct connection');
    });

    test('should open the filelist', async () => {
      const { run, navigate, mockRequest } = await init(PrivateChat);
      mockRequest('POST', 'filelists', { id: CID });
      run('/getlist');
      await waitFor(() =>
        expect(navigate.mock.calls[0]?.[0]).toBe(`/filelists/session/${CID}`),
      );
    });

    test('should not have hub commands', async () => {
      const { run } = await init(PrivateChat);
      expect(run('/topic')).toBe(false);
    });
  });
});

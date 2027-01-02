import HubConstants from '@/constants/HubConstants';

import { APISocket } from '@/services/SocketService';

import * as API from '@/types/api';
// import * as UI from '@/types/ui';

import ChatActionDecorator from './decorators/ChatActionDecorator';
import SessionActionDecorator from './decorators/SessionActionDecorator';
import { SessionCreatorDecorator } from './decorators/SessionCreatorDecorator';

interface CreateSessionProps {
  hubUrl: string;
}

const createSession = SessionCreatorDecorator<API.Hub, CreateSessionProps>({
  existingSessionGetter: ({ hubUrl }, sessionStore) =>
    sessionStore.hubs.getSessionByUrl(hubUrl),
  sectionUrlPath: '/hubs',
  createHandler: ({ hubUrl }, socket) => {
    return socket.post<API.Hub>(HubConstants.SESSIONS_URL, {
      hub_url: hubUrl,
    });
  },
});

const reconnect = (hub: API.Hub, socket: APISocket) => {
  return socket.post(`${HubConstants.SESSIONS_URL}/${hub.id}/reconnect`);
};

export const HubAPIActions = {
  createSession,
  reconnect,
  ...ChatActionDecorator(HubConstants.SESSIONS_URL),
  ...SessionActionDecorator(HubConstants.SESSIONS_URL),
};

import * as API from '@/types/api';

import LogConstants from '@/constants/LogConstants';
import { APISocket } from '@/services/SocketService';

// Reads the content before the given position, or the newest content
export const readLog = (path: string, end: number | undefined, socket: APISocket) => {
  return socket.post<API.LogContent>(LogConstants.READ_URL, { path, end });
};

export const searchLog = (path: string, text: string, socket: APISocket) => {
  return socket.post<API.LogSearchResult>(LogConstants.SEARCH_URL, { path, text });
};

export const findLog = (data: API.LogFindData, socket: APISocket) => {
  return socket.post<{ path: string }>(LogConstants.FIND_URL, data);
};

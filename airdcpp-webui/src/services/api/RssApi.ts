import * as API from '@/types/api';

import { APISocket } from '@/services/SocketService';
import RssConstants from '@/constants/RssConstants';

export const createRssFeed = (
  data: Partial<API.RssFeedBase>,
  socket: APISocket,
): Promise<API.RssFeed> => {
  return socket.post(RssConstants.FEEDS_URL, data);
};

export const updateRssFeed = (
  { id }: Pick<API.RssFeed, 'id'>,
  data: Partial<API.RssFeedBase>,
  socket: APISocket,
) => {
  return socket.patch(`${RssConstants.FEEDS_URL}/${id}`, data);
};

export const refreshRssFeed = ({ id }: Pick<API.RssFeed, 'id'>, socket: APISocket) => {
  return socket.post(`${RssConstants.FEEDS_URL}/${id}/refresh`);
};

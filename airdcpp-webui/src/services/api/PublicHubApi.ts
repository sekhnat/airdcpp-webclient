import * as API from '@/types/api';

import { APISocket } from '@/services/SocketService';
import PublicHubConstants from '@/constants/PublicHubConstants';

type ListId = Pick<API.PublicHubList, 'id'>;

// The copy saved by the client is used when it's recent enough, unless a new download is forced
export const loadPublicHubList = ({ id }: ListId, force: boolean, socket: APISocket) => {
  return socket.post(`${PublicHubConstants.LISTS_URL}/${id}/load`, { force });
};

export const movePublicHubList = (
  { id }: ListId,
  direction: 'up' | 'down',
  socket: APISocket,
) => {
  return socket.post(`${PublicHubConstants.LISTS_URL}/${id}/move`, { direction });
};

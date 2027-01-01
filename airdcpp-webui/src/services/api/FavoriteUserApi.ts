import * as API from '@/types/api';

import { APISocket } from '@/services/SocketService';
import FavoriteUserConstants from '@/constants/FavoriteUserConstants';

export const updateFavoriteUser = (
  { id }: Pick<API.FavoriteUser, 'id'>,
  data: Partial<API.FavoriteUserBase>,
  socket: APISocket,
) => {
  return socket.patch(`${FavoriteUserConstants.USERS_URL}/${id}`, data);
};

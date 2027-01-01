import * as API from '@/types/api';

import { APISocket } from '@/services/SocketService';
import AutoSearchConstants from '@/constants/AutoSearchConstants';

export type AutoSearchUpdate = Partial<
  Omit<API.AutoSearchBase, 'expire_time'> & {
    enabled: boolean;
    file_type: string | null;
    expire_time: number | null;
    allow_duplicate: boolean;
  }
>;

export const updateAutoSearch = (
  { id }: Pick<API.AutoSearch, 'id'>,
  data: AutoSearchUpdate,
  socket: APISocket,
) => {
  return socket.patch(`${AutoSearchConstants.ITEMS_URL}/${id}`, data);
};

export const createAutoSearch = (
  data: AutoSearchUpdate,
  socket: APISocket,
): Promise<API.AutoSearch> => {
  return socket.post(AutoSearchConstants.ITEMS_URL, data);
};

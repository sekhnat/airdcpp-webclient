import * as API from '@/types/api';

import SystemConstants from '@/constants/SystemConstants';
import { APISocket } from '@/services/SocketService';

export const setFinishAction = (
  action: API.FinishActionEnum,
  delayMinutes: number,
  socket: APISocket,
) => {
  return socket.post<API.FinishAction>(SystemConstants.FINISH_ACTION_URL, {
    action,
    delay_minutes: delayMinutes,
  });
};

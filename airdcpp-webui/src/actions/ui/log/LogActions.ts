import IconConstants from '@/constants/IconConstants';
import { findLog } from '@/services/api/LogApi';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

export const getLogUrl = (path: string) => `/logs?file=${encodeURIComponent(path)}`;

// Action for opening a log file
// The logs are available only for administrators as they contain messages of all users
export const buildOpenLogAction = <ItemDataT extends UI.ActionDataValueType>(
  toFindData: (itemData: ItemDataT) => API.LogFindData,
  options: Partial<UI.ActionDefinition<ItemDataT, any>> = {},
) => {
  const handler: UI.ActionHandler<ItemDataT, any> = async ({
    itemData,
    socket,
    navigate,
  }) => {
    const { path } = await findLog(toFindData(itemData), socket);
    await navigate(getLogUrl(path));
  };

  return {
    id: 'openLog',
    displayName: 'Open log',
    access: API.AccessEnum.ADMIN,
    icon: IconConstants.LOG,
    handler,
    ...options,
  };
};

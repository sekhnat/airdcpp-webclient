import { buildOpenLogAction } from '@/actions/ui/log';
import { QueueSourceRemoveAction } from '@/actions/ui/queue/QueueSourceActions';

import { QueueFileRemoveAction } from '@/actions/ui/queue/QueueFileActions';

import {
  disconnectBundleConnections,
  forceBundleConnections,
} from '@/services/api/QueueApi';

import { default as TransferConstants, StatusEnum } from '@/constants/TransferConstants';
import IconConstants from '@/constants/IconConstants';

import * as API from '@/types/api';
import * as UI from '@/types/ui';
import { MENU_DIVIDER } from '@/constants/ActionConstants';

// Filters
type Filter = UI.ActionFilter<API.Transfer>;
const isFilelist: Filter = ({ itemData: transfer }) =>
  !!transfer.type && (transfer.type as API.FileType).content_type === 'filelist';
const isDownload: Filter = ({ itemData: transfer }) => transfer.download;
const isFinished: Filter = ({ itemData: transfer }) =>
  transfer.status.id === StatusEnum.FINISHED;
const removeFile: Filter = (data) =>
  isDownload(data) && isFilelist(data) && !isFinished(data);
const removeSource: Filter = (data) => isDownload(data) && !isFinished(data);

const isBundleDownload: Filter = ({ itemData: transfer }) =>
  transfer.download && !!transfer.queue_bundle_id;

// Handlers
type Handler = UI.ActionHandler<API.Transfer>;
const handleForce: Handler = ({ itemData: transfer, socket }) => {
  return socket.post(`${TransferConstants.TRANSFERS_URL}/${transfer.id}/force`);
};

const handleDisconnect: Handler = ({ itemData: transfer, socket }) => {
  return socket.post(`${TransferConstants.TRANSFERS_URL}/${transfer.id}/disconnect`);
};

const handleForceBundle: Handler = ({ itemData: transfer, socket }) => {
  return forceBundleConnections(transfer.queue_bundle_id!, socket);
};

const handleDisconnectBundle: Handler = ({ itemData: transfer, socket }) => {
  return disconnectBundleConnections(transfer.queue_bundle_id!, socket);
};

const handleRemoveFile: Handler = ({ itemData: transfer, ...other }) => {
  return QueueFileRemoveAction.handler({
    itemData: {
      id: transfer.queue_file_id,
      target: transfer.target,
      name: transfer.name,
    } as API.QueueFile,
    ...other,
  });
};

const handleRemoveSource: Handler = ({ itemData: transfer, ...other }) => {
  return QueueSourceRemoveAction.handler({
    itemData: {
      ...transfer.user,
      id: transfer.user.cid,
      hub_urls: [transfer.user.hub_url],
      flags: transfer.user.flags as API.UserFlag[],
    },
    ...other,
  });
};

export const TransferForceAction = {
  id: 'force',
  displayName: 'Force connect',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.REFRESH_COLORED,
  filter: isDownload,
  handler: handleForce,
};

export const TransferDisconnectAction = {
  id: 'disconnect',
  displayName: 'Disconnect',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.DISCONNECT,
  handler: handleDisconnect,
};

export const TransferForceBundleAction = {
  id: 'forceBundle',
  displayName: 'Force connect bundle',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.REFRESH_COLORED,
  filter: isBundleDownload,
  handler: handleForceBundle,
};

export const TransferDisconnectBundleAction = {
  id: 'disconnectBundle',
  displayName: 'Disconnect bundle',
  access: API.AccessEnum.TRANSFERS,
  icon: IconConstants.DISCONNECT,
  filter: isBundleDownload,
  handler: handleDisconnectBundle,
};

export const TransferRemoveFileAction = {
  id: 'removeFile',
  displayName: 'Remove file from queue',
  access: API.AccessEnum.QUEUE_EDIT,
  icon: IconConstants.REMOVE,
  filter: removeFile,
  handler: handleRemoveFile,
  notifications: {
    onSuccess: 'File {{item.name}} was removed from queue',
  },
};

export const TransferRemoveSourceAction = {
  id: 'removeSource',
  displayName: 'Remove user from queue',
  access: API.AccessEnum.QUEUE_EDIT,
  icon: IconConstants.REMOVE,
  filter: removeSource,
  handler: handleRemoveSource,
  notifications: {
    onSuccess: 'The user {{item.user.nicks}} was removed from {{result.count}} files',
  },
};

const TransferItemActions: UI.ActionListType<API.Transfer> = {
  force: TransferForceAction,
  disconnect: TransferDisconnectAction,
  bundleDivider: MENU_DIVIDER,
  forceBundle: TransferForceBundleAction,
  disconnectBundle: TransferDisconnectBundleAction,
  divider: MENU_DIVIDER,
  removeFile: TransferRemoveFileAction,
  removeSource: TransferRemoveSourceAction,
};

export const TransferActionModule = {
  moduleId: UI.Modules.TRANSFERS,
};

export const TransferItemActionMenu = {
  moduleData: TransferActionModule,
  actions: TransferItemActions,
};

const TransferActions: UI.ActionListType<undefined> = {
  openDownloadLog: buildOpenLogAction(() => ({ type: 'downloads' }), {
    id: 'openDownloadLog',
    displayName: 'Open download log',
  }),
  openUploadLog: buildOpenLogAction(() => ({ type: 'uploads' }), {
    id: 'openUploadLog',
    displayName: 'Open upload log',
  }),
};

export const TransferActionMenu = {
  moduleData: TransferActionModule,
  actions: TransferActions,
};

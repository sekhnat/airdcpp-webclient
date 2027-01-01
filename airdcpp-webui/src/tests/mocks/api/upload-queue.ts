import { MockHintedUser1Response, MockHintedUser2Response } from './user';

import * as API from '@/types/api';

export const UploadQueueItem1Response: API.UploadQueueItem = {
  id: 1,
  name: 'Waiting file.iso',
  path: '/home/airdcpp/share/Waiting/',
  type: {
    id: 'file',
    content_type: 'compressed',
    str: 'iso',
  },
  user: MockHintedUser1Response,
  size: 4000,
  position: 1000,
  time_added: 1700000000,
};

export const UploadQueueItem2Response: API.UploadQueueItem = {
  ...UploadQueueItem1Response,
  id: 2,
  name: 'Another file.iso',
  user: MockHintedUser2Response,
  position: 0,
  time_added: 1700000100,
};

export const UploadQueueListResponse = [
  UploadQueueItem1Response,
  UploadQueueItem2Response,
];

export const FinishedUpload1Response: API.FinishedUpload = {
  id: 10,
  name: 'Finished file.iso',
  path: '/home/airdcpp/share/Finished/',
  type: {
    id: 'file',
    content_type: 'compressed',
    str: 'iso',
  },
  user: MockHintedUser1Response,
  hubs: 'Example hub',
  size: 3 * 1024 * 1024,
  speed: 1024 * 1024,
  time_finished: 1700000200,
};

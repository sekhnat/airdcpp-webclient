import { FileType, HintedUser } from './common';

export interface UploadQueueItem {
  id: number;
  name: string;
  path: string;
  type: FileType;
  user: HintedUser;
  size: number;
  position: number;
  time_added: number;
}

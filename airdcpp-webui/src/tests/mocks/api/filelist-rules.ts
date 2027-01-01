import * as API from '@/types/api';

export const FilelistRuleQueuedResponse: API.FilelistRule = {
  id: 30,
  pattern: 'linux iso',
  regex: false,
  match_type: API.FilelistRuleMatchTypeEnum.FILE_NAME,
  min_size: 100 * 1024 * 1024,
  max_size: 0,
  destination: 'Images',
  comment: 'Installation images',
  enabled: true,
  auto_queue: true,
};

export const FilelistRuleDirectoryResponse: API.FilelistRule = {
  id: 31,
  pattern: '^Example.*',
  regex: true,
  match_type: API.FilelistRuleMatchTypeEnum.DIRECTORY,
  min_size: 0,
  max_size: 0,
  destination: 'ADLSearch',
  comment: '',
  enabled: false,
  auto_queue: false,
};

export const FilelistRuleListResponse = [
  FilelistRuleQueuedResponse,
  FilelistRuleDirectoryResponse,
];

export const enum FilelistRuleMatchTypeEnum {
  FILE_NAME = 'file_name',
  DIRECTORY = 'directory',
  FULL_PATH = 'full_path',
}

export interface FilelistRuleBase {
  pattern: string;
  regex: boolean;
  match_type: FilelistRuleMatchTypeEnum;
  // Bytes, 0 = no limit
  min_size: number;
  max_size: number;
  destination: string;
  comment: string;
  enabled: boolean;
  auto_queue: boolean;
}

export interface FilelistRule extends FilelistRuleBase {
  id: number;
}

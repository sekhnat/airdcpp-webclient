import { HintedUserBase } from './common';

export interface LogFile {
  // Path inside the log directory
  path: string;
  size: number;
  time_modified: number;
}

export interface LogContent {
  text: string;

  // Position of the text in the file
  start: number;
  end: number;

  size: number;
}

export interface LogSearchLine {
  text: string;
  end: number;
}

export interface LogSearchResult {
  lines: LogSearchLine[];

  // All matches aren't included
  incomplete: boolean;
}

export type LogFindData =
  | { type: 'hub' | 'hub_status'; hub_url: string }
  | { type: 'user'; user: HintedUserBase }
  | { type: 'system' | 'downloads' | 'uploads' };

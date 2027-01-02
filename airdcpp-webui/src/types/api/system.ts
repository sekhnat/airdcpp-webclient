export interface SystemInfo {
  cid: string;
  api_version: number;
  api_feature_level: number;
  hostname: string;
  language: string;
  path_separator: string;
  client_version: string;
  client_started: number;
  platform: PlatformEnum;
}

export enum PlatformEnum {
  WINDOWS = 'win32',
  MAC = 'darwin',
  LINUX = 'linux',
  FREEBSD = 'freebsd',
  OTHER = 'other',
}

export enum AwayEnum {
  OFF = 'off',
  IDLE = 'idle',
  MANUAL = 'manual',
}

export interface AwayState {
  id: AwayEnum;
}

export const enum FinishActionEnum {
  NONE = 'none',
  SHUTDOWN = 'shutdown',
  POWEROFF = 'poweroff',
  COMMAND = 'command',
}

// Action that is run after the downloads have finished
export interface FinishAction {
  action: FinishActionEnum;
  delay_minutes: number;

  // Not available while something is being downloaded
  seconds_left: number | null;
}

export interface FinishActionOptions {
  options: {
    id: FinishActionEnum;
    unavailable_reason: string | null;
  }[];
  command_path: string;
}

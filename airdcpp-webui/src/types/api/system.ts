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

// The values are null if they aren't available in the system
export interface SystemResources {
  os: string;
  cpu: string | null;
  system_uptime: number | null;
  memory_total: number | null;
  memory_available: number | null;
  process_memory: number | null;
  process_memory_peak: number | null;
  process_cpu_time: number | null;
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

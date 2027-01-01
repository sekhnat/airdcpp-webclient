import { HintedUser } from './common';

export interface FavoriteUserBase {
  description: string;
  auto_grant_slot: boolean;
  ignore_speed_limit: boolean;
}

export interface FavoriteUser extends FavoriteUserBase {
  id: string;
  user: HintedUser;
  hubs: string;
  last_seen: number;
}

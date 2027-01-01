import IconConstants from '@/constants/IconConstants';
import { updateFavoriteUser } from '@/services/api/FavoriteUserApi';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

const handleSetDescription: UI.ActionHandler<API.FavoriteUser> = (
  { itemData: favoriteUser, socket },
  description: string,
) => {
  return updateFavoriteUser(favoriteUser, { description }, socket);
};

export const FavoriteUserDescriptionAction = {
  id: 'description',
  displayName: 'Edit description',
  access: API.AccessEnum.SETTINGS_EDIT,
  icon: IconConstants.EDIT,
  input: ({ description }: API.FavoriteUser) => ({
    content: 'Enter description for the user {{item.user.nicks}}',
    approveCaption: 'Save',
    inputProps: {
      placeholder: 'Enter description',
      defaultValue: description,
    },
  }),
  handler: handleSetDescription,
};

const FavoriteUserActions: UI.ActionListType<API.FavoriteUser> = {
  description: FavoriteUserDescriptionAction,
};

export const FavoriteUserActionMenu = {
  moduleData: {
    moduleId: UI.Modules.FAVORITE_USERS,
  },
  actions: FavoriteUserActions,
};

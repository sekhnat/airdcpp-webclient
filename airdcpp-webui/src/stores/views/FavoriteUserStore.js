import Reflux from 'reflux';

import FavoriteUserConstants from '@/constants/FavoriteUserConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${FavoriteUserConstants.VIEW_ID}_view`,
  _apiUrl: FavoriteUserConstants.MODULE_URL,
  mixins: [ViewStoreMixin('user')],
});

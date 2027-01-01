import Reflux from 'reflux';

import PublicHubConstants from '@/constants/PublicHubConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${PublicHubConstants.VIEW_ID}_view`,
  _apiUrl: PublicHubConstants.MODULE_URL,
  mixins: [ViewStoreMixin('users', false)],
});

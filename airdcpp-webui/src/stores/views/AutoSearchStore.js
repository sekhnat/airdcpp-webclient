import Reflux from 'reflux';

import AutoSearchConstants from '@/constants/AutoSearchConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${AutoSearchConstants.VIEW_ID}_view`,
  _apiUrl: AutoSearchConstants.MODULE_URL,
  mixins: [ViewStoreMixin('display_name')],
});

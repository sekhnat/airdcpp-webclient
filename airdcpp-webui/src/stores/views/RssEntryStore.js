import Reflux from 'reflux';

import RssConstants from '@/constants/RssConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${RssConstants.ENTRY_VIEW_ID}_view`,
  _apiUrl: RssConstants.MODULE_URL,
  mixins: [ViewStoreMixin('time', false)],
});

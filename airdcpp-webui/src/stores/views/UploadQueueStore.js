import Reflux from 'reflux';

import UploadQueueConstants from '@/constants/UploadQueueConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${UploadQueueConstants.VIEW_ID}_view`,
  _apiUrl: UploadQueueConstants.MODULE_URL,
  mixins: [ViewStoreMixin('time_added')],
});

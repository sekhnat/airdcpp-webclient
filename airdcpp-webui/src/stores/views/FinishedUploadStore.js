import Reflux from 'reflux';

import FinishedUploadConstants from '@/constants/FinishedUploadConstants';
import ViewStoreMixin from '@/mixins/ViewStoreMixin';

export default Reflux.createStore({
  _viewName: `${FinishedUploadConstants.VIEW_ID}_view`,
  _apiUrl: FinishedUploadConstants.MODULE_URL,
  mixins: [ViewStoreMixin('time_finished', false)],
});

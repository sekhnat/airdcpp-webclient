import * as React from 'react';
import { useTranslation } from 'react-i18next';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import ValueFilter from '@/components/table/ValueFilter';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import DataProviderDecorator from '@/decorators/DataProviderDecorator';
import TableFilterDecorator, {
  TableFilterDecoratorChildProps,
} from '@/decorators/TableFilterDecorator';
import { translate } from '@/utils/TranslationUtils';

interface DataProps {
  groups: API.AutoSearchGroup[];
}

const AutoSearchGroupFilter: React.FC<DataProps & TableFilterDecoratorChildProps> = ({
  groups,
  onFilterUpdated,
}) => {
  const { t } = useTranslation();
  return (
    <ValueFilter
      values={groups}
      allCaption={translate('All groups', t, UI.Modules.AUTO_SEARCH)}
      title={translate('Filter by group', t, UI.Modules.AUTO_SEARCH)}
      onFilterUpdated={onFilterUpdated}
    />
  );
};

const AutoSearchGroupFilterDecorated = DataProviderDecorator<
  TableFilterDecoratorChildProps,
  DataProps
>(AutoSearchGroupFilter, {
  urls: {
    groups: AutoSearchConstants.GROUPS_URL,
  },
  onSocketConnected: (addSocketListener, { assignData }) => {
    addSocketListener<API.AutoSearchGroup[]>(
      AutoSearchConstants.MODULE_URL,
      AutoSearchConstants.GROUPS_UPDATED,
      (groups) => assignData({ groups }),
    );
  },
  loaderText: null,
});

export default TableFilterDecorator<object>(
  ({ onFilterUpdated }) => (
    <AutoSearchGroupFilterDecorated onFilterUpdated={onFilterUpdated} />
  ),
  'group',
);

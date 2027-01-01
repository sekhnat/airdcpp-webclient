import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import MenuItemLink from '@/components/semantic/MenuItemLink';
import MenuSection from '@/components/semantic/MenuSection';
import SectionedDropdown from '@/components/semantic/SectionedDropdown';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';
import DataProviderDecorator from '@/decorators/DataProviderDecorator';
import TableFilterDecorator, {
  TableFilterDecoratorChildProps,
} from '@/decorators/TableFilterDecorator';
import { useTranslation } from 'react-i18next';
import { translate } from '@/utils/TranslationUtils';

interface DataProps {
  groups: API.AutoSearchGroup[];
}

type Props = DataProps & TableFilterDecoratorChildProps;

const AutoSearchGroupFilter: React.FC<Props> = ({ groups, onFilterUpdated }) => {
  const { t } = useTranslation();
  const [selectedGroup, setSelectedGroup] = React.useState<string | null>(null);

  const handleSelect = (group: string | null) => {
    onFilterUpdated(group, group ? API.FilterMethod.EXACT : API.FilterMethod.PARTIAL);
    setSelectedGroup(group);
  };

  // Renamed or removed?
  React.useEffect(() => {
    if (selectedGroup && !groups.includes(selectedGroup)) {
      handleSelect(null);
    }
  }, [groups]);

  if (!groups.length) {
    return null;
  }

  const getCaption = (group: string | null) =>
    group ?? translate('All groups', t, UI.Modules.AUTO_SEARCH);

  return (
    <SectionedDropdown
      className="top right pointing"
      caption={getCaption(selectedGroup)}
      triggerIcon="filter"
      button={true}
    >
      <MenuSection
        caption={translate('Filter by group', t, UI.Modules.AUTO_SEARCH)}
        icon={IconConstants.FILTER}
      >
        {[null, ...groups].map((group) => (
          <MenuItemLink
            key={group ?? ''}
            active={selectedGroup === group}
            onClick={() => handleSelect(group)}
          >
            {getCaption(group)}
          </MenuItemLink>
        ))}
      </MenuSection>
    </SectionedDropdown>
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

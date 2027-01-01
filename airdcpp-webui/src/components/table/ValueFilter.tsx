import * as React from 'react';

import * as API from '@/types/api';

import MenuItemLink from '@/components/semantic/MenuItemLink';
import MenuSection from '@/components/semantic/MenuSection';
import SectionedDropdown from '@/components/semantic/SectionedDropdown';
import IconConstants from '@/constants/IconConstants';
import { TableFilterDecoratorChildProps } from '@/decorators/TableFilterDecorator';

interface ValueFilterProps extends TableFilterDecoratorChildProps {
  values: string[];

  // Caption of the option that shows all items
  allCaption: string;
  title: string;
}

// Dropdown for showing only the rows with an exact value
const ValueFilter: React.FC<ValueFilterProps> = ({
  values,
  allCaption,
  title,
  onFilterUpdated,
}) => {
  const [selectedValue, setSelectedValue] = React.useState<string | null>(null);

  const handleSelect = (value: string | null) => {
    onFilterUpdated(value, value ? API.FilterMethod.EXACT : API.FilterMethod.PARTIAL);
    setSelectedValue(value);
  };

  // Renamed or removed?
  React.useEffect(() => {
    if (selectedValue && !values.includes(selectedValue)) {
      handleSelect(null);
    }
  }, [values]);

  if (!values.length) {
    return null;
  }

  return (
    <SectionedDropdown
      className="top right pointing"
      caption={selectedValue ?? allCaption}
      triggerIcon="filter"
      button={true}
    >
      <MenuSection caption={title} icon={IconConstants.FILTER}>
        {[null, ...values].map((value) => (
          <MenuItemLink
            key={value ?? ''}
            active={selectedValue === value}
            onClick={() => handleSelect(value)}
          >
            {value ?? allCaption}
          </MenuItemLink>
        ))}
      </MenuSection>
    </SectionedDropdown>
  );
};

export default ValueFilter;

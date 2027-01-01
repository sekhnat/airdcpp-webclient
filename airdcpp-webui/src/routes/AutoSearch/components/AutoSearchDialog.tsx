import * as React from 'react';

import { ErrorResponse } from 'airdcpp-apisocket';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { NewAutoSearchState } from '@/actions/ui/auto-search';
import Form, { FormFieldSettingHandler, FormSaveHandler } from '@/components/form/Form';
import Checkbox from '@/components/semantic/Checkbox';
import RouteModal from '@/components/semantic/RouteModal';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import FileTypeField from '@/routes/Search/components/options-panel/FileTypeField';
import { createAutoSearch, updateAutoSearch } from '@/services/api/AutoSearchApi';
import { translateForm } from '@/utils/FormUtils';
import t from '@/utils/tcomb-form';

import {
  AutoSearchFormValue,
  fromFormValue,
  getFields,
  toFormValue,
} from './AutoSearchFields';

interface AutoSearchDialogProps {
  moduleT: UI.ModuleTranslator;
  groups: API.AutoSearchGroup[];
}

interface DataProps extends DataProviderDecoratorChildProps {
  // Default values for new items
  item: API.AutoSearch;
}

type Props = AutoSearchDialogProps & ModalRouteDecoratorChildProps;

// Values of the new items may be provided by other pages or by the duplicated item
const getSourceItem = (item: API.AutoSearch, isNew: boolean, state: unknown) => {
  const source = isNew ? (state as NewAutoSearchState | null)?.source : undefined;
  if (!source) {
    return item;
  }

  const ret = { ...item, ...source };
  if (ret.expire_time && ret.expire_time * 1000 <= Date.now()) {
    ret.expire_time = item.expire_time;
  }

  return ret;
};

const isDuplicateError = (error: ErrorResponse) =>
  error.code === 422 &&
  (error.json as { code?: string } | undefined)?.code === 'already_exists';

const AutoSearchDialog: React.FC<Props & DataProps> = ({
  item,
  groups,
  moduleT,
  params,
  location,
  socket,
}) => {
  const { translate } = moduleT;
  const isNew = !params.itemId;

  const formRef = React.useRef<Form<AutoSearchFormValue>>(null);
  const addedRef = React.useRef(new Set<string>());

  const definitions = React.useMemo(() => translateForm(getFields(isNew), moduleT), []);
  const sourceValue = React.useMemo(
    () => toFormValue(getSourceItem(item, isNew, location.state)),
    [],
  );

  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [hasDuplicates, setHasDuplicates] = React.useState(false);
  const [allowDuplicates, setAllowDuplicates] = React.useState(false);

  const saveItems = async (
    changedFields: Partial<AutoSearchFormValue>,
    allFields: Partial<AutoSearchFormValue>,
  ) => {
    const duplicateOptions = allowDuplicates ? { allow_duplicate: true } : {};
    if (!isNew) {
      await updateAutoSearch(
        item,
        { ...fromFormValue(changedFields), ...duplicateOptions },
        socket,
      );
      return;
    }

    const { search_string: searchStrings, ...other } = fromFormValue(allFields);
    const lines = (searchStrings || '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line, index, all) => !!line && all.indexOf(line) === index);

    for (const line of lines) {
      // Some of the items may have been added already if saving failed earlier
      if (!addedRef.current.has(line)) {
        await createAutoSearch(
          { ...other, ...duplicateOptions, search_string: line },
          socket,
        );
        addedRef.current.add(line);
      }
    }
  };

  const onSave: FormSaveHandler<AutoSearchFormValue> = async (...args) => {
    try {
      await saveItems(...args);
    } catch (e) {
      setHasDuplicates(isDuplicateError(e));
      throw e;
    }
  };

  const handleSave = async () => {
    try {
      await formRef.current!.save();
    } catch (e) {
      // The invalid field may be hidden
      setShowAdvanced(true);
      throw e;
    }
  };

  const onFieldSetting: FormFieldSettingHandler<AutoSearchFormValue> = (
    id,
    fieldOptions,
    { general, numbers },
  ) => {
    const isHash = general?.file_type === 'tth';
    switch (id) {
      case 'file_type': {
        Object.assign(fieldOptions, {
          factory: t.form.Select,
          template: FileTypeField,
          options: [],
        });
        break;
      }
      case 'group': {
        Object.assign(fieldOptions, {
          nullOption: {
            value: '',
            text: translate('No group'),
          },
          factory: t.form.Select,
          options: groups.map((name) => ({ value: name, text: name })),
        });
        break;
      }
      case 'expire_date': {
        fieldOptions.type = 'date';
        break;
      }
      case 'start_time':
      case 'end_time': {
        fieldOptions.type = 'time';
        break;
      }
      case 'target': {
        fieldOptions.disabled = general?.action === API.AutoSearchActionEnum.REPORT;
        break;
      }
      case 'match_method':
      case 'match_pattern':
      case 'excluded':
      case 'match_full_path': {
        fieldOptions.disabled = isHash;
        break;
      }
      case 'check_queued':
      case 'check_shared': {
        fieldOptions.disabled = general?.file_type !== 'directory';
        break;
      }
      case 'current_number':
      case 'max_number':
      case 'number_length': {
        fieldOptions.disabled = !numbers?.use_params;
        break;
      }
      default:
    }
  };

  return (
    <RouteModal
      className="auto-search"
      title={translate(isNew ? 'Add auto search' : 'Edit auto search')}
      onApprove={handleSave}
      closable={false}
      icon={IconConstants.AUTO_SEARCH}
    >
      <div className={showAdvanced ? undefined : 'simple'}>
        <Form<AutoSearchFormValue>
          ref={formRef}
          onFieldSetting={onFieldSetting}
          onSave={onSave}
          fieldDefinitions={definitions}
          sourceValue={sourceValue}
        />
      </div>
      {hasDuplicates && (
        <div className="ui segment">
          <Checkbox
            id="allow-duplicates"
            checked={allowDuplicates}
            onChange={setAllowDuplicates}
            caption={translate('Save even if the same search string exists already')}
          />
        </div>
      )}
      <Checkbox
        id="show-advanced"
        type="toggle"
        checked={showAdvanced}
        onChange={setShowAdvanced}
        caption={translate('Show advanced options')}
      />
    </RouteModal>
  );
};

export default ModalRouteDecorator<AutoSearchDialogProps>(
  DataProviderDecorator<Props, DataProps>(AutoSearchDialog, {
    urls: {
      item: ({ params }, socket) =>
        socket.get(
          params.itemId
            ? `${AutoSearchConstants.ITEMS_URL}/${params.itemId}`
            : AutoSearchConstants.DEFAULTS_URL,
        ),
    },
  }),
  'entries/:itemId?',
);

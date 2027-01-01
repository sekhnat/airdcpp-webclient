import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Form, { FormFieldSettingHandler, FormSaveHandler } from '@/components/form/Form';
import RouteModal from '@/components/semantic/RouteModal';
import AutoSearchConstants from '@/constants/AutoSearchConstants';
import IconConstants from '@/constants/IconConstants';
import RssConstants from '@/constants/RssConstants';
import { useSession } from '@/context/AppStoreContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import {
  MatchMethodCaptions,
  toOptions,
} from '@/routes/AutoSearch/components/AutoSearchFields';
import { updateRssFeed } from '@/services/api/RssApi';
import { hasAccess } from '@/utils/AuthUtils';
import { translateForm } from '@/utils/FormUtils';
import t from '@/utils/tcomb-form';

import RssFilterListField from './RssFilterListField';

const ActionCaptions: Record<API.RssFilterActionEnum, string> = {
  [API.RssFilterActionEnum.DOWNLOAD]: 'Search and download',
  [API.RssFilterActionEnum.ADD_AUTO_SEARCH]: 'Add a disabled auto search',
  [API.RssFilterActionEnum.REMOVE]: 'Remove the entry from the list',
};

const Fields: UI.FormFieldDefinition[] = [
  {
    key: 'filters',
    title: '',
    type: API.SettingTypeEnum.LIST,
    item_type: API.SettingTypeEnum.STRUCT,
    definitions: [
      {
        key: 'pattern',
        title: 'Pattern for the title',
        type: API.SettingTypeEnum.STRING,
      },
      {
        key: 'match_method',
        title: 'Match type',
        type: API.SettingTypeEnum.STRING,
        default_value: API.MatchMethodEnum.PARTIAL,
        options: toOptions(MatchMethodCaptions),
      },
      {
        key: 'action',
        title: 'Action',
        type: API.SettingTypeEnum.STRING,
        default_value: API.RssFilterActionEnum.DOWNLOAD,
        options: toOptions(ActionCaptions),
      },
      {
        key: 'target',
        title: 'Target directory',
        type: API.SettingTypeEnum.DIRECTORY_PATH,
        optional: true,
        help: 'The default download directory is used if this is empty',
      },
      {
        key: 'format_time',
        title: 'Replace %Y (year), %m (month) and %d (day) in the target directory',
        type: API.SettingTypeEnum.BOOLEAN,
      },
      {
        key: 'group',
        title: 'Auto search group',
        type: API.SettingTypeEnum.STRING,
        optional: true,
      },
      {
        key: 'expire_days',
        title: 'Stop searching after (days)',
        type: API.SettingTypeEnum.NUMBER,
        default_value: 3,
        min: 0,
        help: '0 = never',
      },
      {
        key: 'exact_match',
        title: 'The name of the directory must be exactly the same as the title',
        type: API.SettingTypeEnum.BOOLEAN,
        default_value: true,
      },
      {
        key: 'skip_dupes',
        title: 'Skip titles that are already in share or queue',
        type: API.SettingTypeEnum.BOOLEAN,
        default_value: true,
      },
    ],
  },
];

interface RssFiltersDialogProps {
  moduleT: UI.ModuleTranslator;
}

interface DataProps extends DataProviderDecoratorChildProps {
  feed: API.RssFeed;
  groups: API.AutoSearchGroup[];
}

interface Entry extends UI.FormValueMap {
  filters: any[];
}

type Props = RssFiltersDialogProps & ModalRouteDecoratorChildProps;

const RssFiltersDialog: React.FC<Props & DataProps> = ({
  feed,
  groups,
  moduleT,
  socket,
}) => {
  const formRef = React.useRef<Form<Entry>>(null);
  const definitions = React.useMemo(() => translateForm(Fields, moduleT), []);
  const sourceValue = React.useMemo<Entry>(() => ({ filters: feed.filters }), []);

  // The groups of the existing filters may have been removed
  const groupNames = React.useMemo(() => {
    const filterGroups = feed.filters.map(({ group }) => group).filter(Boolean);
    return Array.from(new Set([...groups, ...filterGroups]));
  }, []);

  const onSave: FormSaveHandler<Entry> = (changedFields, { filters }) =>
    updateRssFeed(feed, { filters: filters as API.RssFilter[] }, socket) as Promise<any>;

  const onFieldSetting: FormFieldSettingHandler<Entry> = (id, fieldOptions) => {
    if (id !== 'filters') {
      return;
    }

    const options = fieldOptions as any;
    options.template = RssFilterListField;
    Object.assign(options.item.fields.group, {
      nullOption: {
        value: '',
        text: moduleT.translate('No group'),
      },
      factory: t.form.Select,
      options: groupNames.map((name) => ({ value: name, text: name })),
    });
  };

  return (
    <RouteModal
      className="rss-filters"
      title={moduleT.t('feedFilters', {
        defaultValue: 'Filters of {{feed.name}}',
        replace: { feed },
      })}
      onApprove={() => formRef.current!.save()}
      closable={false}
      icon={IconConstants.FILTER}
    >
      <p>
        {moduleT.t(
          'filtersHelp',
          // eslint-disable-next-line max-len
          'The filters are applied to new entries. Only the first matching filter is used, but the ones that remove entries are always checked first. Target, group and the options below them are for the auto search that is created from the entry.',
        )}
      </p>
      <Form<Entry>
        ref={formRef}
        onSave={onSave}
        onFieldSetting={onFieldSetting}
        fieldDefinitions={definitions}
        sourceValue={sourceValue}
      />
    </RouteModal>
  );
};

const RssFiltersDialogDecorated = DataProviderDecorator<
  Props & { groupAccess: boolean },
  DataProps
>(RssFiltersDialog, {
  urls: {
    feed: ({ params }, socket) =>
      socket.get(`${RssConstants.FEEDS_URL}/${params.feedId}`),
    groups: ({ groupAccess }, socket) =>
      groupAccess ? socket.get(AutoSearchConstants.GROUPS_URL) : Promise.resolve([]),
  },
});

export default ModalRouteDecorator<RssFiltersDialogProps>((props) => {
  const session = useSession();
  return (
    <RssFiltersDialogDecorated
      {...props}
      groupAccess={hasAccess(session, API.AccessEnum.AUTO_SEARCH_VIEW)}
    />
  );
}, 'filters/:feedId');

import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { HighlightRuleAPIActions } from '@/actions/store/HighlightRuleActions';
import { editHighlightRule } from '@/actions/ui/highlight-rule';
import { ColorField } from '@/components/form/fields/ColorField';
import Form, {
  FormFieldChangeHandler,
  FormFieldSettingHandler,
  FormSaveHandler,
} from '@/components/form/Form';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import {
  useSessionStoreApi,
  useSessionStoreProperty,
} from '@/context/SessionStoreContext';
import { useSocket } from '@/context/SocketContext';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import { translateForm } from '@/utils/FormUtils';
import { compileHighlightRule } from '@/utils/HighlightRuleUtils';

import HighlightRulePreview from './HighlightRulePreview';

export const ContextCaptions: Record<API.HighlightRuleContextEnum, string> = {
  [API.HighlightRuleContextEnum.CHAT]: 'Chat messages',
  [API.HighlightRuleContextEnum.USER]: 'User lists',
  [API.HighlightRuleContextEnum.FILELIST]: 'Filelists',
  [API.HighlightRuleContextEnum.SEARCH]: 'Search results',
};

export const UserPropertyCaptions: Record<API.HighlightRuleUserPropertyEnum, string> = {
  [API.HighlightRuleUserPropertyEnum.NICK]: 'Nick',
  [API.HighlightRuleUserPropertyEnum.DESCRIPTION]: 'Description',
  [API.HighlightRuleUserPropertyEnum.IP]: 'IP address',
};

const toOptions = (captions: Record<string, string>) =>
  Object.entries(captions).map(([id, name]) => ({ id, name }));

const createFlag = (key: string, title: string, help?: string) => ({
  key,
  title,
  help,
  type: API.SettingTypeEnum.BOOLEAN,
});

const Fields: UI.FormFieldDefinition[] = [
  {
    key: 'pattern',
    title: 'Pattern',
    type: API.SettingTypeEnum.STRING,
  },
  createFlag('regex', 'Regular expression'),
  createFlag('case_sensitive', 'Case sensitive'),
  createFlag('whole_word', 'Match whole words only'),
  {
    key: 'contexts',
    title: 'Use in',
    type: API.SettingTypeEnum.LIST,
    item_type: API.SettingTypeEnum.STRING,
    default_value: [API.HighlightRuleContextEnum.CHAT],
    options: toOptions(ContextCaptions),
    help: 'The name of the item is matched in filelists and search results',
  },
  createFlag('whole_line', 'Color the whole chat message'),
  createFlag('notify', 'Show a popup for matching chat messages'),
  createFlag(
    'sound',
    'Play a sound for matching chat messages',
    'The sound can be changed from the notification settings',
  ),
  {
    key: 'user_property',
    title: 'Match in user lists',
    type: API.SettingTypeEnum.STRING,
    default_value: API.HighlightRuleUserPropertyEnum.NICK,
    options: toOptions(UserPropertyCaptions),
  },
  {
    key: 'color',
    title: 'Text color',
    type: API.SettingTypeEnum.STRING,
    optional: true,
  },
  {
    key: 'background_color',
    title: 'Background color',
    type: API.SettingTypeEnum.STRING,
    optional: true,
  },
  createFlag('bold', 'Bold'),
  createFlag('italic', 'Italic'),
  createFlag('underline', 'Underline'),
  createFlag('strikethrough', 'Strikethrough'),
  {
    ...createFlag('enabled', 'Enabled'),
    default_value: true,
  },
];

const DEFAULT_RULE: API.HighlightRule = {
  pattern: '',
  regex: false,
  case_sensitive: false,
  whole_word: false,
  whole_line: false,
  notify: false,
  sound: false,
  contexts: [API.HighlightRuleContextEnum.CHAT],
  user_property: API.HighlightRuleUserPropertyEnum.NICK,
  color: '#db2828',
  background_color: null,
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  enabled: true,
};

interface HighlightRuleDialogProps {
  moduleT: UI.ModuleTranslator;
}

interface Entry extends API.HighlightRule, UI.FormValueMap {}

type Props = HighlightRuleDialogProps & ModalRouteDecoratorChildProps;

// The form returns empty values as nulls
const toRule = (value: Partial<Entry>): API.HighlightRule => ({
  ...DEFAULT_RULE,
  ...value,
  pattern: value.pattern ?? '',
  contexts: value.contexts ?? [],
  color: value.color || null,
  background_color: value.background_color || null,
});

const HighlightRuleDialog: React.FC<Props> = ({ moduleT, params }) => {
  const socket = useSocket();
  const sessionStoreApi = useSessionStoreApi();
  const formRef = React.useRef<Form<Entry>>(null);
  const definitions = React.useMemo(() => translateForm(Fields, moduleT), []);

  // Other users may change the rules while the dialog is open
  const [oldRule] = React.useState<API.HighlightRule | undefined>(() =>
    params.ruleId
      ? sessionStoreApi.getState().highlightRules.rules[Number(params.ruleId) - 1]
      : undefined,
  );
  const [preview, setPreview] = React.useState(oldRule ?? DEFAULT_RULE);

  const onFieldChanged: FormFieldChangeHandler<Entry> = (id, value) =>
    setPreview(toRule(value));

  const onSave: FormSaveHandler<Entry> = async (changedFields, allFields) => {
    const newRule = toRule(allFields);

    try {
      compileHighlightRule(newRule);
    } catch (e) {
      // Show it in the form
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw {
        code: 422,
        message: (e as Error).message,
        json: { field: 'pattern', message: (e as Error).message, code: 'invalid' },
      };
    }

    const sessionStore = sessionStoreApi.getState();
    if (oldRule) {
      await editHighlightRule(
        oldRule,
        (rules, index) => {
          rules[index] = newRule;
        },
        sessionStore,
        socket,
      );
    } else {
      const { rules } = sessionStore.highlightRules;
      await HighlightRuleAPIActions.saveRules([...rules, newRule], socket);
    }
  };

  const onFieldSetting: FormFieldSettingHandler<Entry> = (
    id,
    fieldOptions,
    formValue,
  ) => {
    const hasContext = (context: API.HighlightRuleContextEnum) =>
      !!formValue.contexts?.includes(context);

    if (id === 'color' || id === 'background_color') {
      fieldOptions.template = ColorField;
      fieldOptions.config = {
        defaultColor: id === 'color' ? '#000000' : '#ffffff',
        resetCaption: moduleT.translate('Use default'),
      };
    } else if (id === 'whole_line' || id === 'notify' || id === 'sound') {
      fieldOptions.disabled = !hasContext(API.HighlightRuleContextEnum.CHAT);
    } else if (id === 'user_property') {
      fieldOptions.disabled = !hasContext(API.HighlightRuleContextEnum.USER);
    }
  };

  if (params.ruleId && !oldRule) {
    return (
      <RouteModal
        title={moduleT.translate('Edit rule')}
        closable={true}
        icon={IconConstants.EDIT}
      >
        {moduleT.translate('The rule was not found')}
      </RouteModal>
    );
  }

  return (
    <RouteModal
      className="highlight-rule-dialog"
      title={moduleT.translate(oldRule ? 'Edit rule' : 'Add rule')}
      onApprove={() => formRef.current!.save()}
      closable={false}
      icon={IconConstants.EDIT}
    >
      <HighlightRulePreview rule={preview} moduleT={moduleT} />
      <Form<Entry>
        ref={formRef}
        fieldDefinitions={definitions}
        onFieldChanged={onFieldChanged}
        onFieldSetting={onFieldSetting}
        onSave={onSave}
        sourceValue={(oldRule ?? DEFAULT_RULE) as Entry}
      />
    </RouteModal>
  );
};

// The rules may not have been received yet when the dialog is opened directly from the address
const HighlightRuleDialogLoader: React.FC<Props> = (props) => {
  const rulesFetched = useSessionStoreProperty(
    ({ highlightRules, initialDataFetched }) =>
      initialDataFetched || !!highlightRules.rules.length,
  );

  return !rulesFetched && !!props.params.ruleId ? null : (
    <HighlightRuleDialog {...props} />
  );
};

export default ModalRouteDecorator<HighlightRuleDialogProps>(
  HighlightRuleDialogLoader,
  'rules/:ruleId?',
);

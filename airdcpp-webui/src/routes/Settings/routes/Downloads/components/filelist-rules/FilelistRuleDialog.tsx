import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import SizeField from '@/components/form/fields/SizeField';
import Form, { FormFieldSettingHandler, FormSaveHandler } from '@/components/form/Form';
import RouteModal from '@/components/semantic/RouteModal';
import FilelistRuleConstants from '@/constants/FilelistRuleConstants';
import IconConstants from '@/constants/IconConstants';
import { useSession } from '@/context/AppStoreContext';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import { hasAccess } from '@/utils/AuthUtils';
import { translateForm } from '@/utils/FormUtils';

export const MatchTypeCaptions: Record<API.FilelistRuleMatchTypeEnum, string> = {
  [API.FilelistRuleMatchTypeEnum.FILE_NAME]: 'File name',
  [API.FilelistRuleMatchTypeEnum.DIRECTORY]: 'Directory name',
  [API.FilelistRuleMatchTypeEnum.FULL_PATH]: 'Full path',
};

const Fields: UI.FormFieldDefinition[] = [
  {
    key: 'pattern',
    title: 'Pattern',
    type: API.SettingTypeEnum.STRING,
  },
  {
    key: 'regex',
    title: 'Regular expression',
    type: API.SettingTypeEnum.BOOLEAN,
  },
  {
    key: 'match_type',
    title: 'Match',
    type: API.SettingTypeEnum.STRING,
    default_value: API.FilelistRuleMatchTypeEnum.FILE_NAME,
    options: Object.entries(MatchTypeCaptions).map(([id, name]) => ({ id, name })),
    help: 'The directories are separated with \\ in full paths',
  },
  {
    key: 'min_size',
    title: 'Minimum file size',
    type: API.SettingTypeEnum.NUMBER,
    optional: true,
  },
  {
    key: 'max_size',
    title: 'Maximum file size',
    type: API.SettingTypeEnum.NUMBER,
    optional: true,
  },
  {
    key: 'destination',
    title: 'Result directory',
    type: API.SettingTypeEnum.STRING,
    optional: true,
    // eslint-disable-next-line max-len
    help: 'Name of the directory for the results in the filelist. Rules may use the same directory, and the results of the ones using the name Discard are not shown.',
  },
  {
    key: 'comment',
    title: 'Comment',
    type: API.SettingTypeEnum.STRING,
    optional: true,
  },
  {
    key: 'auto_queue',
    title: 'Download the matching files automatically',
    type: API.SettingTypeEnum.BOOLEAN,
  },
  {
    key: 'enabled',
    title: 'Enabled',
    type: API.SettingTypeEnum.BOOLEAN,
    default_value: true,
  },
];

interface FilelistRuleDialogProps {
  moduleT: UI.ModuleTranslator;
  onSaved: () => void;
}

interface DataProps extends DataProviderDecoratorChildProps {
  rule?: API.FilelistRule;
}

interface Entry extends API.FilelistRuleBase, UI.FormValueMap {}

type Props = FilelistRuleDialogProps & ModalRouteDecoratorChildProps;

const FilelistRuleDialog: React.FC<Props & DataProps> = ({
  rule,
  moduleT,
  onSaved,
  socket,
}) => {
  const session = useSession();
  const formRef = React.useRef<Form<Entry>>(null);
  const definitions = React.useMemo(() => translateForm(Fields, moduleT), []);

  const sourceValue = React.useMemo<Entry | undefined>(() => {
    if (!rule) {
      return undefined;
    }

    const { id, ...entry } = rule;
    return entry as Entry;
  }, []);

  const onSave: FormSaveHandler<Entry> = async (changedFields, allFields) => {
    const { RULES_URL } = FilelistRuleConstants;
    if (!rule) {
      // Default values aren't included in the changed fields
      await socket.post(RULES_URL, allFields);
    } else {
      await socket.patch(`${RULES_URL}/${rule.id}`, changedFields);
    }

    onSaved();
  };

  const onFieldSetting: FormFieldSettingHandler<Entry> = (
    id,
    fieldOptions,
    formValue,
  ) => {
    if (id === 'min_size' || id === 'max_size') {
      fieldOptions.template = SizeField;
      fieldOptions.disabled =
        formValue.match_type === API.FilelistRuleMatchTypeEnum.DIRECTORY;
    } else if (id === 'auto_queue') {
      fieldOptions.disabled = !hasAccess(session, API.AccessEnum.DOWNLOAD);
    }
  };

  return (
    <RouteModal
      className="filelist-rule"
      title={moduleT.translate(rule ? 'Edit rule' : 'Add rule')}
      onApprove={() => formRef.current!.save()}
      closable={false}
      icon={IconConstants.EDIT}
    >
      <Form<Entry>
        ref={formRef}
        fieldDefinitions={definitions}
        onFieldSetting={onFieldSetting}
        onSave={onSave}
        sourceValue={sourceValue}
      />
    </RouteModal>
  );
};

export default ModalRouteDecorator<FilelistRuleDialogProps>(
  DataProviderDecorator<Props, DataProps>(FilelistRuleDialog, {
    urls: {
      rule: ({ params }, socket) => {
        if (!params.ruleId) {
          return Promise.resolve(undefined);
        }

        return socket.get(`${FilelistRuleConstants.RULES_URL}/${params.ruleId}`);
      },
    },
  }),
  'rules/:ruleId?',
);

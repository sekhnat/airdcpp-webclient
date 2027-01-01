import * as React from 'react';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import Form, { FormFieldSettingHandler, FormSaveHandler } from '@/components/form/Form';
import RouteModal from '@/components/semantic/RouteModal';
import IconConstants from '@/constants/IconConstants';
import UserCommandConstants from '@/constants/UserCommandConstants';
import DataProviderDecorator, {
  DataProviderDecoratorChildProps,
} from '@/decorators/DataProviderDecorator';
import ModalRouteDecorator, {
  ModalRouteDecoratorChildProps,
} from '@/decorators/ModalRouteDecorator';
import { translateForm } from '@/utils/FormUtils';

export const TypeCaptions: Record<API.UserCommandTypeEnum, string> = {
  [API.UserCommandTypeEnum.SEPARATOR]: 'Separator',
  [API.UserCommandTypeEnum.CHAT]: 'Hub chat message',
  [API.UserCommandTypeEnum.PRIVATE_MESSAGE]: 'Private message',
  [API.UserCommandTypeEnum.RAW]: 'Raw protocol command',
};

export const ContextCaptions: Record<API.UserCommandContextEnum, string> = {
  [API.UserCommandContextEnum.HUB]: 'Hubs',
  [API.UserCommandContextEnum.USER]: 'Users',
  [API.UserCommandContextEnum.SEARCH]: 'Search results',
  [API.UserCommandContextEnum.FILELIST]: 'Filelists',
};

const toOptions = (captions: Record<string, string>) =>
  Object.keys(captions).map((id) => ({ id, name: captions[id] }));

const Fields: UI.FormFieldDefinition[] = [
  {
    key: 'type',
    title: 'Type',
    type: API.SettingTypeEnum.STRING,
    default_value: API.UserCommandTypeEnum.CHAT,
    // Separators aren't shown in the menus
    options: toOptions(TypeCaptions).filter(
      ({ id }) => id !== API.UserCommandTypeEnum.SEPARATOR,
    ),
  },
  {
    key: 'name',
    title: 'Name',
    type: API.SettingTypeEnum.STRING,
    help: 'Use / for creating submenus (and // for a normal slash)',
  },
  {
    key: 'command',
    title: 'Command',
    type: API.SettingTypeEnum.TEXT,
    // eslint-disable-next-line max-len
    help: 'You may use parameters such as %[userNI] (nick of the user), %[myNI] (own nick), %[fileFN] (path of the file) and %[line:Reason] (asked when running the command)',
  },
  {
    key: 'nick',
    title: 'Receiver of the private message',
    type: API.SettingTypeEnum.STRING,
    optional: true,
  },
  {
    key: 'contexts',
    title: 'Show in menus',
    type: API.SettingTypeEnum.LIST,
    item_type: API.SettingTypeEnum.STRING,
    default_value: [API.UserCommandContextEnum.USER],
    options: toOptions(ContextCaptions),
  },
  {
    key: 'hub_url',
    title: 'Hub address',
    type: API.SettingTypeEnum.STRING,
    optional: true,
    // eslint-disable-next-line max-len
    help: 'Leave empty for all NMDC hubs (or for all hubs if the command is a message). Use adc:// for all ADC hubs, and op (NMDC) or adc://op (ADC) for hubs where you are an operator.',
  },
  {
    key: 'once',
    title: 'Send only once per user when multiple items are selected',
    type: API.SettingTypeEnum.BOOLEAN,
  },
];

interface UserCommandDialogProps {
  moduleT: UI.ModuleTranslator;
  onSaved: () => void;
}

interface DataProps extends DataProviderDecoratorChildProps {
  command?: API.UserCommand;
}

interface Entry extends API.UserCommandBase, UI.FormValueMap {}

type Props = UserCommandDialogProps & ModalRouteDecoratorChildProps;

const UserCommandDialog: React.FC<Props & DataProps> = ({
  command,
  moduleT,
  onSaved,
  socket,
}) => {
  const formRef = React.useRef<Form<Entry>>(null);
  const definitions = React.useMemo(() => translateForm(Fields, moduleT), []);

  const sourceValue = React.useMemo<Entry | undefined>(() => {
    if (!command) {
      return undefined;
    }

    const { id, ...entry } = command;
    return entry as Entry;
  }, []);

  const onSave: FormSaveHandler<Entry> = async (changedFields, allFields) => {
    if (!command) {
      // Default values aren't included in the changed fields
      await socket.post(UserCommandConstants.COMMANDS_URL, allFields);
    } else {
      await socket.patch(
        `${UserCommandConstants.COMMANDS_URL}/${command.id}`,
        changedFields,
      );
    }

    onSaved();
  };

  const onFieldSetting: FormFieldSettingHandler<Entry> = (
    id,
    fieldOptions,
    formValue,
  ) => {
    if (id === 'nick') {
      fieldOptions.disabled = formValue.type !== API.UserCommandTypeEnum.PRIVATE_MESSAGE;
    }
  };

  return (
    <RouteModal
      className="user-command"
      title={moduleT.translate(command ? 'Edit command' : 'Add command')}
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

export default ModalRouteDecorator<UserCommandDialogProps>(
  DataProviderDecorator<Props, DataProps>(UserCommandDialog, {
    urls: {
      command: ({ params }, socket) => {
        if (!params.commandId) {
          return Promise.resolve(undefined);
        }

        return socket.get(`${UserCommandConstants.COMMANDS_URL}/${params.commandId}`);
      },
    },
  }),
  'commands/:commandId?',
);

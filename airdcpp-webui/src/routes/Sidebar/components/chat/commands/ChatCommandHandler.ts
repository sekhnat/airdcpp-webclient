import { getModuleT } from '@/utils/TranslationUtils';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import {
  canUseChatCommand,
  CHAT_COMMAND_MODULE,
  findChatCommand,
  formatText,
  getUsageError,
  parseChatCommand,
} from './ChatCommandUtils';

const PUBLIC_PARAM = 'pub';

const Categories = [
  UI.ChatCommandCategoryEnum.CHAT,
  UI.ChatCommandCategoryEnum.USERS,
  UI.ChatCommandCategoryEnum.LIMITS,
  UI.ChatCommandCategoryEnum.STATUS,
  UI.ChatCommandCategoryEnum.SHARE,
  UI.ChatCommandCategoryEnum.QUEUE,
];

export const getChatCommandHelp = (
  { help }: UI.ChatCommand,
  moduleT: UI.ModuleTranslator,
) => moduleT.translate(help, ['help']);

const formatCommand = (command: UI.ChatCommand, moduleT: UI.ModuleTranslator) => {
  const names = [command.name, ...(command.aliases ?? [])].map((name) => `/${name}`);
  const params = command.allowPublic ? `[${PUBLIC_PARAM}]` : command.params;
  return `\t${names.join(', ')}${params ? ` ${params}` : ''} - ${getChatCommandHelp(command, moduleT)}`;
};

const getHelpString = (
  commands: UI.ChatCommandList,
  session: UI.AuthenticatedSession,
  moduleT: UI.ModuleTranslator,
) => {
  const allowedCommands = commands.filter((command) =>
    canUseChatCommand(command, session),
  );

  const sections = Categories.map((category) => ({
    category,
    items: allowedCommands.filter((command) => command.category === category),
  }))
    .filter(({ items }) => !!items.length)
    .map(({ category, items }) =>
      [
        moduleT.translate(category),
        ...items.map((command) => formatCommand(command, moduleT)),
      ].join('\n'),
    );

  const publicHelp = formatText(
    { moduleT },
    'publicHelp',
    // eslint-disable-next-line max-len
    'The results are visible only to you. Add "{{param}}" after the commands that support it to send the result to the chat.',
    { param: PUBLIC_PARAM },
  );
  return [moduleT.translate('Chat commands'), ...sections, publicHelp].join('\n\n');
};

type CommandProps = Omit<UI.ChatCommandData, 'params' | 'moduleT'> & {
  chatCommands: UI.ChatCommandList;
};

// Returns false if the command should be handled by the extensions
export const handleChatCommand = (
  text: string,
  { chatCommands, ...props }: CommandProps,
) => {
  const parsed = parseChatCommand(text);
  if (!parsed) {
    return false;
  }

  const { socket, session, chatApi, chatSession, t } = props;
  const moduleT = getModuleT(t, CHAT_COMMAND_MODULE);

  const showPrivate = (message: string, severity = API.SeverityEnum.INFO) => {
    chatApi.sendStatusMessage(socket, chatSession, {
      text: message,
      severity,
      type: API.StatusMessageTypeEnum.PRIVATE,
      owner: `session:${session.session_id}`,
    });
  };

  const { name, params } = parsed;
  if (name === 'help') {
    showPrivate(getHelpString(chatCommands, session, moduleT));

    // The extensions have their own commands
    return false;
  }

  const command = findChatCommand(name, chatCommands);
  if (!command) {
    return false;
  }

  const run = async () => {
    if (!canUseChatCommand(command, session)) {
      throw new Error(
        formatText(
          { moduleT },
          'noPermission',
          `You don't have the permission to use the command /{{command}}`,
          { command: name },
        ),
      );
    }

    // Required parameters are in format <param>
    if (!params && command.params?.startsWith('<')) {
      throw getUsageError(name, command.params, { moduleT });
    }

    const result = await command.handler({ ...props, params, moduleT });
    if (!result) {
      return;
    }

    if (command.allowPublic && params.toLowerCase() === PUBLIC_PARAM) {
      chatApi.sendChatMessage(socket, chatSession, { text: result });
    } else {
      showPrivate(result);
    }
  };

  run().catch((e) => {
    showPrivate(typeof e === 'string' ? e : (e as Error).message, API.SeverityEnum.ERROR);
  });

  return true;
};

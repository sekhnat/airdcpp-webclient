import * as UI from '@/types/ui';

import { canUseChatCommand, findChatCommand } from './ChatCommandUtils';

// Commands for completing the text of the message
export const getChatCommandSuggestions = (
  query: string,
  commands: UI.ChatCommandList,
  session: UI.AuthenticatedSession,
) => {
  const name = query.toLowerCase();

  // The message should be sent when pressing enter
  if (name === 'help' || findChatCommand(name, commands)) {
    return [];
  }

  return commands.filter(
    (command) =>
      [command.name, ...(command.aliases ?? [])].some((n) => n.startsWith(name)) &&
      canUseChatCommand(command, session),
  );
};

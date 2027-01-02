import { AddTempShareResponse } from '@/services/api/ShareApi';
import { SessionItemBase, SessionItem } from './sessions';

import * as API from '@/types/api';
import * as UI from '@/types/ui';

import { APISocket } from '@/services/SocketService';
import { MessageSlice } from './session-store';
import { SessionAPIActions } from './session-layout';
import { ActionHandlerProps } from './actions';
import { Formatter } from '@/context/FormatterContext';

export interface ChatAPIActions {
  sendChatMessage: (
    socket: APISocket,
    chatSession: SessionItemBase,
    text: API.OutgoingChatMessage,
  ) => void;
  sendStatusMessage: (
    socket: APISocket,
    chatSession: SessionItemBase,
    message: API.OutgoingChatStatusMessage,
  ) => void;
  fetchMessages: (
    socket: APISocket,
    chatSession: SessionItemBase,
    messageStore: MessageSlice,
  ) => void;
}

export type ChatFileUploadHandler = (file: File) => Promise<AddTempShareResponse>;

// Chat commands
export const enum ChatCommandCategoryEnum {
  CHAT = 'Chat',
  USERS = 'Search and users',
  LIMITS = 'Limits',
  STATUS = 'Status',
  SHARE = 'Share and hashing',
  QUEUE = 'Queue and logs',
}

export interface ChatCommandProps extends ActionHandlerProps {
  session: UI.AuthenticatedSession;
  formatter: Formatter;
}

export interface ChatCommandData<
  SessionT extends SessionItemBase = SessionItemBase,
> extends ChatCommandProps {
  // Text after the command (empty if there are no parameters)
  params: string;

  chatSession: SessionT;
  chatApi: ChatController['chatApi'];
  hubUrl: string | undefined;
  moduleT: UI.ModuleTranslator;
}

// The returned text is shown to the user
export type ChatCommandResult = string | void;

export interface ChatCommand<SessionT extends SessionItemBase = any> {
  name: string;
  aliases?: string[];

  // Description of the parameters, such as "<nick> [message]"
  params?: string;
  help: string;
  category: ChatCommandCategoryEnum;

  access?: API.AccessEnum;

  // The result can be sent to the chat with the parameter "pub"
  // It's visible only to the current user otherwise
  allowPublic?: boolean;

  handler: (
    data: ChatCommandData<SessionT>,
  ) => ChatCommandResult | Promise<ChatCommandResult>;
}

export type ChatCommandList = ChatCommand[];

export interface ChatController {
  chatApi: ChatAPIActions & SessionAPIActions<SessionItemBase>;
  chatCommands: ChatCommandList;
  handleFileUpload: ChatFileUploadHandler;
  chatSession: SessionItem;
  sessionType: string;
  hubUrl?: string;
}

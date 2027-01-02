import React, { useEffect } from 'react';

import { OnChangeHandlerFunc } from 'react-mentions';
import { useLocation, useNavigate } from 'react-router';

import * as UI from '@/types/ui';

import {
  loadSessionProperty,
  removeSessionProperty,
  saveSessionProperty,
} from '@/utils/BrowserUtils';
import { handleChatCommand } from '../commands/ChatCommandHandler';
import { isSecretCommand } from '../commands/ChatCommandUtils';

import { useSocket } from '@/context/SocketContext';
import { useAppStoreApi, useSession } from '@/context/AppStoreContext';
import { useFormatter } from '@/context/FormatterContext';
import { useSessionStoreApi } from '@/context/SessionStoreContext';

const loadState = (sessionStorageKey: string) => {
  const text = loadSessionProperty(sessionStorageKey, '');
  // console.log('Loading state for key:', sessionStorageKey, text);
  return text;
};

const saveState = (text: string, sessionStorageKey: string) => {
  if (text) {
    // console.log('Saving state for key:', sessionStorageKey, text);
    saveSessionProperty(sessionStorageKey, text);
  } else {
    // console.log('Removing state for key:', sessionStorageKey);
    removeSessionProperty(sessionStorageKey);
  }
};

const generateSessionStorageKey = (session: UI.SessionItem, sessionType: string) => {
  return `last_message_${sessionType}_${session.id}`;
};

interface MessageComposerProps {
  t: UI.TranslateF;
  chatController: UI.ChatController;
}

export const useMessageComposer = ({ chatController, t }: MessageComposerProps) => {
  const session = useSession();
  const [inputText, setInputText] = React.useState('');
  const socket = useSocket();
  const formatter = useFormatter();
  const location = useLocation();
  const navigate = useNavigate();
  const sessionStoreApi = useSessionStoreApi();
  const appStoreApi = useAppStoreApi();

  // Returns false if the text should be sent
  const handleCommand = (text: string) => {
    const { chatApi, chatCommands, chatSession, hubUrl } = chatController;
    return handleChatCommand(text, {
      chatApi,
      chatCommands,
      chatSession,
      hubUrl,
      t,
      socket,
      session,
      formatter,
      location,
      navigate,
      sessionStore: sessionStoreApi.getState(),
      appStore: appStoreApi.getState(),
    });
  };

  const updateText = (newText: string) => {
    const storageKey = generateSessionStorageKey(
      chatController.chatSession,
      chatController.sessionType,
    );

    // Don't save passwords
    saveState(isSecretCommand(newText) ? '' : newText, storageKey);
    setInputText(newText);
  };

  const appendText = (toAppend: string) => {
    let newText = inputText;
    if (newText) {
      newText += ' ';
    }
    newText += toAppend;

    updateText(newText);
  };

  const handleSend = (text: string) => {
    const { chatApi, chatSession } = chatController;
    chatApi.sendChatMessage(socket, chatSession, { text });
  };

  useEffect(() => {
    const storageKey = generateSessionStorageKey(
      chatController.chatSession,
      chatController.sessionType,
    );
    setInputText(loadState(storageKey));
  }, [chatController.chatSession.id]);

  const onTextChanged: OnChangeHandlerFunc = (
    event,
    markupValue,
    plainValue,
    mentions,
  ) => {
    // Workaround for spellcheck replacement truncation: when there are no mentions,
    // the markup value equals the plain value from the underlying textarea.
    // Prefer it to avoid react-mentions plain text mapping edge cases.
    // https://github.com/airdcpp-web/airdcpp-webclient/issues/501
    const hasMentions = Array.isArray(mentions) && mentions.length > 0;
    updateText(hasMentions ? plainValue : markupValue);
  };

  const sendText = () => {
    // Trim only from end to allow chat messages such as " +help" to be
    // sent to other users
    // This will also prevent sending empty messages
    const textTrimmed = inputText.replace(/\s+$/, '');

    // Clear the text first as the command may open another chat
    updateText('');

    // Unknown commands are sent for the extensions, the API won't send them to other users
    if (textTrimmed && !handleCommand(textTrimmed)) {
      handleSend(textTrimmed);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendText();
    }
  };

  return {
    sendText,
    text: inputText,
    onKeyDown,
    onTextChanged,
    appendText,
  };
};

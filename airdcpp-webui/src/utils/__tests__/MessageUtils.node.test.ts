import { describe, expect, test } from 'vitest';

import * as UI from '@/types/ui';

import { checkSplice } from '../MessageUtils';

// Status messages are created from the other types
const createMessages = (...types: string[]) =>
  types.map((type, id) =>
    type === 'chat' ? { chat_message: { id } } : { log_message: { id, type } },
  ) as UI.MessageListItem[];

const getIds = (messages: UI.MessageListItem[] | undefined) =>
  messages?.map((item) => (item.chat_message ?? item.log_message)!.id);

describe('message cache', () => {
  const messages = createMessages('chat', 'private', 'server', 'spam', 'chat', 'private');

  // Private messages aren't included in the count of the API
  test('should not remove messages because of private messages', () => {
    expect(checkSplice(messages, 3)).toBe(messages);
    expect(checkSplice(messages, 10)).toBe(messages);
  });

  test('should remove the oldest messages', () => {
    expect(getIds(checkSplice(messages, 2))).toEqual([1, 2, 3, 4, 5]);
    expect(getIds(checkSplice(messages, 1))).toEqual([3, 4, 5]);
  });

  test('should remove all messages when the cache was cleared', () => {
    expect(checkSplice(messages, 0)).toEqual([]);
  });

  test('should keep private messages in an empty chat', () => {
    const privateMessages = createMessages('private');
    expect(checkSplice(privateMessages, 0)).toBe(privateMessages);
    expect(checkSplice(undefined, 0)).toBeUndefined();
  });
});

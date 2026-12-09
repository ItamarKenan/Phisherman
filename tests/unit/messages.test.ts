import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  parseMailTabMessage,
  parseWorkerMessage,
} from '../../src/core/messages.ts';

describe('parseMailTabMessage', () => {
  const hello = { type: 'HELLO', protocol: PROTOCOL_VERSION, provider: 'gmail', pageLang: 'he' };

  it('accepts a valid HELLO', () => {
    expect(parseMailTabMessage(hello)).toEqual(hello);
  });

  it('rejects an unknown provider', () => {
    expect(parseMailTabMessage({ ...hello, provider: 'yahoo' })).toBeNull();
  });

  it('rejects an unknown message type', () => {
    expect(parseMailTabMessage({ ...hello, type: 'SET_CONSENT' })).toBeNull();
  });

  it('rejects malformed input', () => {
    for (const raw of [null, undefined, 'HELLO', 42, [], {}, { type: 'HELLO' }]) {
      expect(parseMailTabMessage(raw)).toBeNull();
    }
  });

  it('rejects an over-long language tag', () => {
    expect(parseMailTabMessage({ ...hello, pageLang: 'x'.repeat(36) })).toBeNull();
  });
});

describe('parseWorkerMessage', () => {
  it('accepts a valid HELLO_ACK', () => {
    const ack = { type: 'HELLO_ACK', protocol: PROTOCOL_VERSION };
    expect(parseWorkerMessage(ack)).toEqual(ack);
  });

  it('rejects a mail-tab message', () => {
    expect(
      parseWorkerMessage({ type: 'HELLO', protocol: 1, provider: 'gmail', pageLang: 'en' }),
    ).toBeNull();
  });
});

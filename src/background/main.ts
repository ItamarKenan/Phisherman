/**
 * Service worker entry point. Event wiring only: detection logic, storage and network calls
 * live in their own modules and are added in later steps.
 *
 * The service worker can be stopped at any time, so nothing essential is kept in module state.
 */

import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseMailTabMessage,
  type WorkerMessage,
} from '../core/messages.ts';
import { isTrustedMailTab } from './senderCheck.ts';

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== MAIL_PORT) return;

  if (!isTrustedMailTab(port.sender, chrome.runtime.id)) {
    port.disconnect();
    return;
  }

  port.onMessage.addListener((raw: unknown) => {
    const message = parseMailTabMessage(raw);
    if (!message) return;

    switch (message.type) {
      case 'HELLO': {
        const ack: WorkerMessage = { type: 'HELLO_ACK', protocol: PROTOCOL_VERSION };
        port.postMessage(ack);
        break;
      }
    }
  });
});

import type { InfrastructureAppError } from '@lib/errors';
import { err, fromThrowableAsync, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { noop } from '@lib/utils';

import { mailDeliveryFailed } from './mail-errors';
import { MAIL_SEND_TIMEOUT_MS } from './mail-transport';

import type { MailTransport, OutboundMail } from './mail-transport';

/** Where and as whom to send through Resend. */
export interface ResendMailTransportOptions {
  readonly apiKey: string;
  /** Verified sender, e.g. `Civo <no-reply@example.org>`. */
  readonly from: string;
  /** Explicit URL to Resend's API (e.g. 'https://api.resend.com/emails') */
  readonly apiUrl: string;
}

/**
 * Sends through Resend's HTTP API with the platform `fetch`, so no SDK is
 * added (dependencies.md). Failures carry the status only: the response
 * body is never copied into an error, and the API key never leaves the
 * request header.
 */
export class ResendMailTransport implements MailTransport {
  constructor(private readonly options: ResendMailTransportOptions) {}

  send(mail: OutboundMail): AppResultAsync<void, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const response = await fetch(this.options.apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.options.from,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          // Resend takes attachments as base64 text.
          attachments: mail.attachments?.map(({ filename, content, contentType }) => ({
            filename,
            content: Buffer.from(content, 'utf8').toString('base64'),
            content_type: contentType,
          })),
        }),
        signal: AbortSignal.timeout(MAIL_SEND_TIMEOUT_MS),
      });
      await response.body?.cancel().catch(noop);
      return { ok: response.ok, status: response.status };
    }, mailDeliveryFailed).andThen((outcome) =>
      outcome.ok ? ok(undefined) : err(mailDeliveryFailed({ status: outcome.status })),
    );
  }
}

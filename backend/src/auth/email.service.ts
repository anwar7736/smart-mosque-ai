import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthEmailService {
  private readonly logger = new Logger(AuthEmailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendVerificationCode(
    email: string,
    name: string,
    code: string,
  ) {
    const apiKey = this.config.get<string>('RESEND_KEY')
      || this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('MAIL_FROM_ADDRESS');
    if (!apiKey || !from) {
      throw new ServiceUnavailableException('Email delivery is not configured.');
    }

    const senderName = this.config.get<string>('MAIL_FROM_NAME') || 'Smart MosqueAI';
    const escapedName = escapeHtml(name);
    const text = `Hello ${name},\n\nYour Smart MosqueAI verification code is ${code}. It expires in 10 minutes.`;

    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${senderName} <${from}>`,
          to: [email],
          subject: 'Your Smart MosqueAI verification code',
          text,
          html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:32px;color:#143b3c"><p style="font-size:13px;font-weight:700;letter-spacing:1px;color:#147d78">SMART MOSQUEAI</p><h1 style="font-size:24px">Verify your email</h1><p>Hello ${escapedName}, use this code to continue:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 0">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.error(
        'Resend API request failed.',
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException('Email delivery failed. Please try again later.');
    }

    if (!response.ok) {
      this.logger.error(`Resend API returned HTTP ${response.status}.`);
      throw new ServiceUnavailableException('Email delivery failed. Please try again later.');
    }
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

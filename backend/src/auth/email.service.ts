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
      throw new ServiceUnavailableException('ইমেইল পাঠানোর ব্যবস্থা কনফিগার করা নেই।');
    }

    const senderName = this.config.get<string>('MAIL_FROM_NAME') || 'Smart MosqueAI';
    const escapedName = escapeHtml(name);
    const text = `নমস্কার ${name},\n\nআপনার Smart MosqueAI যাচাইকরণ কোড হলো ${code}। এটি ১০ মিনিটের মধ্যে মেয়াদ উত্তীর্ণ হবে।`;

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
          subject: 'আপনার Smart MosqueAI যাচাইকরণ কোড',
          text,
          html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:32px;color:#143b3c"><p style="font-size:13px;font-weight:700;letter-spacing:1px;color:#147d78">SMART MOSQUEAI</p><h1 style="font-size:24px">আপনার ইমেইল যাচাই করুন</h1><p>নমস্কার ${escapedName}, এগিয়ে যেতে এই কোডটি ব্যবহার করুন:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 0">${code}</p><p>এই কোডটির মেয়াদ ১০ মিনিট। আপনি যদি এটি অনুরোধ না করে থাকেন, এই ইমেইলটি উপেক্ষা করুন।</p></div>`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.error(
        'Resend API request failed.',
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException('ইমেইল পাঠানো যায়নি। পরে আবার চেষ্টা করুন।');
    }

    if (!response.ok) {
      this.logger.error(`Resend API returned HTTP ${response.status}.`);
      throw new ServiceUnavailableException('ইমেইল পাঠানো যায়নি। পরে আবার চেষ্টা করুন।');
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

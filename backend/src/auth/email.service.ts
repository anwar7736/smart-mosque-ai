import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

@Injectable()
export class AuthEmailService {
  constructor(private readonly config: ConfigService) {}

  async sendVerificationCode(
    email: string,
    name: string,
    code: string,
  ) {
    const host = this.config.get<string>('SMTP_HOST');
    const from = this.config.get<string>('MAIL_FROM_ADDRESS');
    if (!host || !from) {
      throw new ServiceUnavailableException('Email delivery is not configured.');
    }

    const port = Number(this.config.get<string>('SMTP_PORT') || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new ServiceUnavailableException('Email delivery configuration is invalid.');
    }

    const transporter = createTransport({
      host,
      port,
      secure: this.config.get<string>('SMTP_SECURE') === 'true',
      auth: this.config.get<string>('SMTP_USER')
        ? {
            user: this.config.get<string>('SMTP_USER'),
            pass: this.config.get<string>('SMTP_PASSWORD'),
          }
        : undefined,
    });
    const senderName = this.config.get<string>('MAIL_FROM_NAME') || 'Smart MosqueAI';
    await transporter.sendMail({
      from: `"${senderName}" <${from}>`,
      to: email,
      subject: 'Your Smart MosqueAI verification code',
      text: `Hello ${name},\n\nYour Smart MosqueAI verification code is ${code}. It expires in 10 minutes.`,
    });
  }
}

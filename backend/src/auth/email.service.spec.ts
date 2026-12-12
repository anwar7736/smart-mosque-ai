import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AuthEmailService } from './email.service';

describe('AuthEmailService Resend delivery', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends verification mail through the Resend API', async () => {
    const values: Record<string, string> = {
      RESEND_KEY: 're_test_key',
      MAIL_FROM_ADDRESS: 'no-reply@example.com',
      MAIL_FROM_NAME: 'Smart MosqueAI',
    };
    const config = { get: (key: string) => values[key] } as unknown as ConfigService;
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));
    const service = new AuthEmailService(config);

    await service.sendVerificationCode('admin@example.com', '<Admin>', '012345');

    expect(fetch).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
      method: 'POST',
      headers: {
        Authorization: 'Bearer re_test_key',
        'Content-Type': 'application/json',
      },
    }));
    const request = fetch.mock.calls[0][1];
    const body = JSON.parse(String(request?.body));
    expect(body.from).toBe('Smart MosqueAI <no-reply@example.com>');
    expect(body.to).toEqual(['admin@example.com']);
    expect(body.html).toContain('&lt;Admin&gt;');
  });

  it('surfaces provider failures instead of reporting a successful send', async () => {
    const config = {
      get: (key: string) => ({
        RESEND_API_KEY: 're_test_key',
        MAIL_FROM_ADDRESS: 'no-reply@example.com',
      }[key]),
    } as unknown as ConfigService;
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
    const service = new AuthEmailService(config);

    await expect(service.sendVerificationCode('admin@example.com', 'Admin', '012345'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

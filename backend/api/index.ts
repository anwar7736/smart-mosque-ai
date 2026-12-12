import type { Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';

let appPromise: Promise<INestApplication> | undefined;

async function getApp() {
  if (!appPromise) {
    appPromise = createApp().then(async (app) => {
      await app.init();
      return app;
    }).catch((error: unknown) => {
      appPromise = undefined;
      throw error;
    });
  }
  return appPromise;
}

export default async function handler(request: Request, response: Response) {
  const requestUrl = new URL(request.url, 'http://localhost');
  const route = requestUrl.searchParams.get('__route');
  if (route !== null) {
    requestUrl.searchParams.delete('__route');
    request.url = `/api/${route.replace(/^\/+/, '')}${requestUrl.search}`;
  }

  try {
    const app = await getApp();
    const expressHandler = app.getHttpAdapter().getInstance();
    return expressHandler(request, response);
  } catch (error) {
    console.error(
      'Vercel Nest API initialization failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return response.status(503).json({
      message: 'The API could not start. Check the Vercel function logs and required environment variables.',
    });
  }
}

import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { bengaliValidationMessages } from './common/bengali-validation';
import helmet from 'helmet';

export function configureApp(app: INestApplication) {
  app.use(helmet());
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:3001')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new BadRequestException({
      statusCode: 400,
      message: bengaliValidationMessages(errors),
      error: 'Bad Request',
    }),
  }));
}

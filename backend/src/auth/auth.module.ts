import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController, PlatformPasswordResetController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthEmailService } from './email.service';
import { JwtStrategy } from './jwt.strategy';
import { MosqueAccessGuard } from './mosque-access.guard';
import { PermissionsGuard } from './permissions.guard';
import { PlatformAdminGuard } from './platform-admin.guard';
import { AccountController } from './account.controller';

@Module({
  imports: [
    ConfigModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) {
          throw new Error('JWT_SECRET must be configured with at least 32 characters.');
        }
        return { secret, signOptions: { expiresIn: '8h' } };
      },
    }),
  ],
  controllers: [AuthController, PlatformPasswordResetController, AccountController],
  providers: [
    AuthService,
    AuthEmailService,
    JwtStrategy,
    MosqueAccessGuard,
    PermissionsGuard,
    PlatformAdminGuard,
  ],
  exports: [
    AuthService,
    AuthEmailService,
    JwtModule,
    MosqueAccessGuard,
    PermissionsGuard,
    PlatformAdminGuard,
  ],
})
export class AuthModule {}

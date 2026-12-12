import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class EmailVerificationDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @Length(6, 6)
  otp!: string;
}

export class EmailOnlyDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class PasswordResetDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @Length(64, 64)
  reset_token!: string;

  @IsString()
  @Length(8, 255)
  password!: string;
}

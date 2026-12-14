import { IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  mosqueSlug?: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  otp?: string;
}

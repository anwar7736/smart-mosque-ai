import { IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class TenantOptionsDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @Matches(/^\d{6}$/)
  otp?: string;
}

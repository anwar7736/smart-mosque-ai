import { IsEmail, IsString, MinLength } from 'class-validator';

export class TenantOptionsDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

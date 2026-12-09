import {
  IsBoolean,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class CreateMosqueDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsString()
  @MinLength(5)
  address!: string;

  @IsString()
  @MinLength(2)
  city!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsString()
  @MinLength(2)
  initialAdminName!: string;

  @IsEmail()
  initialAdminEmail!: string;

  @IsString()
  @MinLength(12)
  initialAdminPassword!: string;

  @IsOptional()
  @IsBoolean()
  publishImmediately?: boolean;

  @IsOptional()
  @IsString()
  sslCommerzStoreId?: string;

  @IsOptional()
  @IsString()
  sslCommerzStorePassword?: string;

  @IsOptional()
  @IsBoolean()
  sslCommerzSandbox?: boolean;
}

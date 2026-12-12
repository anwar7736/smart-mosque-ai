import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class MosqueRegistrationCodeDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;
}

export class MosqueRegistrationVerificationDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @Length(6, 6)
  otp!: string;
}

export class MosqueRegistrationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  mosqueName!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(255)
  address!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  city!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsString()
  @MinLength(12)
  @MaxLength(255)
  password!: string;

  @IsString()
  @Length(64, 64)
  registration_token!: string;
}

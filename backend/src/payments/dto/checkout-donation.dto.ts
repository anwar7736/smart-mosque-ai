import { DonationType } from '@prisma/client';
import { IsBoolean, IsEmail, IsEnum, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CheckoutDonationDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(10)
  amount!: number;

  @IsEnum(DonationType)
  type!: DonationType;

  @IsOptional()
  @IsString()
  fundId?: string;

  @IsString()
  @MinLength(2)
  donorName!: string;

  @IsEmail()
  donorEmail!: string;

  @IsOptional()
  @IsString()
  donorPhone?: string;
}

export class SslCommerzCallbackDto {
  @IsString()
  tran_id!: string;

  @IsOptional()
  @IsString()
  val_id?: string;
}

export class SslCommerzSettingsDto {
  @IsString()
  @MinLength(1)
  storeId!: string;

  @IsOptional()
  @IsString()
  storePassword?: string;

  @IsBoolean()
  sandbox!: boolean;
}

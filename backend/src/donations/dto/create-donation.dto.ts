import { DonationType } from '@prisma/client';
import { IsEmail, IsEnum, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CreateDonationDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount!: number;

  @IsEnum(DonationType)
  type!: DonationType;

  @IsOptional()
  @IsString()
  fundId?: string;

  @IsOptional()
  @IsString()
  donorMembershipId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  donorName?: string;

  @IsOptional()
  @IsEmail()
  donorEmail?: string;

  @IsOptional()
  @IsString()
  donorPhone?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

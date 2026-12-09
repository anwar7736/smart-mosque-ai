import { DonationStatus, DonationType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export class DonationQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsEnum(DonationType)
  type?: DonationType;

  @IsOptional()
  @IsEnum(DonationStatus)
  status?: DonationStatus;
}

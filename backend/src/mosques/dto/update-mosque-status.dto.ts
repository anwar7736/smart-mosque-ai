import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateMosqueStatusDto {
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsBoolean()
  isSuspended?: boolean;
}

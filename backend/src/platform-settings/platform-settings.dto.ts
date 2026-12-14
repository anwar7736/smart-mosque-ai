import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdatePlatformFeaturesDto {
  @IsOptional()
  @IsBoolean()
  onlinePaymentsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  aiAssistantEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  supportImageUrl?: string;
}

export class UpdateMosqueFeaturesDto {
  @IsOptional()
  @IsBoolean()
  onlinePaymentsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  aiAssistantEnabled?: boolean;
}

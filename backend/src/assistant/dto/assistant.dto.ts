import { IsNumber, IsOptional, IsString, MinLength } from 'class-validator';

export class AssistantMessageDto {
  @IsString()
  @MinLength(2)
  message!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}

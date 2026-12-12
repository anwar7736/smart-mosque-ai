import { IsString, Length, MaxLength, MinLength } from 'class-validator';

export class AdminInviteDto {
  @IsString()
  @MaxLength(63)
  mosque_slug!: string;

  @IsString()
  @Length(64, 64)
  token!: string;
}

export class AdminInviteAcceptDto extends AdminInviteDto {
  @IsString()
  @MinLength(12)
  @MaxLength(255)
  password!: string;
}

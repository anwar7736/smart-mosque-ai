import { IsArray, IsString, Matches, MinLength } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{2,40}$/)
  key!: string;

  @IsArray()
  @IsString({ each: true })
  permissions!: string[];
}

export class ChangeMemberRoleDto {
  @IsString()
  @MinLength(2)
  roleKey!: string;
}

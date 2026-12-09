import { IsEmail, IsString, MinLength } from 'class-validator';

export class AddMemberDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(12)
  password!: string;

  @IsString()
  @MinLength(2)
  roleKey!: string;
}

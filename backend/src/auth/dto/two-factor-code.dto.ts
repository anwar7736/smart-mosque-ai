import { Matches } from 'class-validator';

export class TwoFactorCodeDto {
  @Matches(/^\d{6}$/)
  code!: string;
}

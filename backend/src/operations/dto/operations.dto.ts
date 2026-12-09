import { IsDateString, IsEmail, IsEnum, IsNumber, IsOptional, IsString, IsUrl, Min, MinLength } from 'class-validator';
import { VolunteerAssignmentStatus } from '@prisma/client';

export class CreateExpenseDto {
  @IsString()
  @MinLength(2)
  category!: string;

  @IsString()
  @MinLength(3)
  description!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsDateString()
  incurredAt!: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  receiptUrl?: string;
}

export class UpdateExpenseDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  category?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  description?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsDateString()
  incurredAt?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  receiptUrl?: string;
}

export class CreateAssetDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(2)
  category!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  purchaseValue?: number;

  @IsOptional()
  @IsString()
  condition?: string;

  @IsOptional()
  @IsString()
  maintenanceNotes?: string;
}

export class UpdateAssetDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  category?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  purchaseValue?: number;

  @IsOptional()
  @IsString()
  condition?: string;

  @IsOptional()
  @IsString()
  maintenanceNotes?: string;
}

export class CreateEventDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsDateString()
  startsAt!: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  isPublished?: boolean;
}

export class CreateVolunteerDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsString()
  availability?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  membershipId?: string;
}

export class CreateVolunteerAssignmentDto {
  @IsString()
  volunteerId!: string;

  @IsOptional()
  @IsString()
  eventId?: string;

  @IsString()
  @MinLength(2)
  duty!: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;
}

export class UpsertPrayerScheduleDto {
  @IsDateString()
  date!: string;

  @IsOptional()
  @IsString()
  fajrJamaat?: string;

  @IsOptional()
  @IsString()
  dhuhrJamaat?: string;

  @IsOptional()
  @IsString()
  asrJamaat?: string;

  @IsOptional()
  @IsString()
  maghribJamaat?: string;

  @IsOptional()
  @IsString()
  ishaJamaat?: string;

  @IsOptional()
  @IsString()
  jummahJamaat?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssignmentStatusDto {
  @IsEnum(VolunteerAssignmentStatus)
  status!: VolunteerAssignmentStatus;
}

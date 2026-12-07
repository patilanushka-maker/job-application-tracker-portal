import { ApplicationStatus, WorkMode } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateApplicationDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty({ message: 'companyName is required' })
  @MaxLength(150, { message: 'companyName must not exceed 150 characters' })
  companyName!: string;

  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty({ message: 'jobTitle is required' })
  @MaxLength(150, { message: 'jobTitle must not exceed 150 characters' })
  jobTitle!: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(150, { message: 'location must not exceed 150 characters' })
  location?: string;

  @IsOptional()
  @IsEnum(WorkMode, {
    message: 'workMode must be one of: ONSITE, HYBRID, REMOTE',
  })
  workMode?: WorkMode;

  @IsOptional()
  @Transform(trimIfString)
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'jobUrl must be a valid http or https URL' },
  )
  @MaxLength(500, { message: 'jobUrl must not exceed 500 characters' })
  jobUrl?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(100, { message: 'salaryRange must not exceed 100 characters' })
  salaryRange?: string;

  @IsOptional()
  @IsEnum(ApplicationStatus, {
    message:
      'status must be one of: SAVED, APPLIED, OA, SCREEN, TECH, HM, OFFER, REJECT, WITHDRAWN, ACCEPTED',
  })
  status?: ApplicationStatus;

  @IsOptional()
  @IsISO8601(
    { strict: true },
    { message: 'appliedDate must be a valid ISO 8601 date string' },
  )
  appliedDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'notes must not exceed 5000 characters' })
  notes?: string;
}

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
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const UPDATABLE_FIELDS = [
  'companyName',
  'jobTitle',
  'location',
  'workMode',
  'jobUrl',
  'salaryRange',
  'status',
  'appliedDate',
  'notes',
] as const;

@ValidatorConstraint({ name: 'atLeastOneUpdatableField', async: false })
class AtLeastOneUpdatableFieldConstraint
  implements ValidatorConstraintInterface
{
  validate(_value: unknown, args: ValidationArguments): boolean {
    const dto = args.object as Record<string, unknown>;
    return UPDATABLE_FIELDS.some((field) => dto[field] !== undefined);
  }

  defaultMessage(): string {
    return 'At least one updatable field must be provided';
  }
}

@ValidatorConstraint({ name: 'optionalNonEmptyString', async: false })
class OptionalNonEmptyStringConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    if (value === undefined) {
      return true;
    }
    const [maxLength] = args.constraints as [number];
    return (
      typeof value === 'string' &&
      value.length > 0 &&
      value.length <= maxLength
    );
  }

  defaultMessage(args: ValidationArguments): string {
    const [maxLength] = args.constraints as [number];
    return `${args.property} must be a non-empty string with at most ${maxLength} characters`;
  }
}

export class UpdateApplicationDto {
  @Transform(trimIfString)
  @Validate(AtLeastOneUpdatableFieldConstraint)
  @Validate(OptionalNonEmptyStringConstraint, [150])
  companyName?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty({ message: 'jobTitle must not be empty' })
  @MaxLength(150, { message: 'jobTitle must not exceed 150 characters' })
  jobTitle?: string;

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

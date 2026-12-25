import { Transform } from 'class-transformer';
import { IsBooleanString, IsIn, IsISO8601, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, MaxLength } from 'class-validator';

export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Forms send '' for an empty box; store null instead. */
const blankToNull = Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value));

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The form always sends every field, so create and edit share one shape. */
export class ApplicationDto {
  @trim @Length(1, 120, { message: 'Enter the company name.' }) company: string;
  @trim @Length(1, 160, { message: 'Enter the position.' }) position: string;
  @IsString() @MaxLength(40_000, { message: 'The job description is too long (40,000 characters at most).' }) jdText: string;
  @blankToNull @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'The job link must start with http:// or https://.' })
  @MaxLength(2000) jobUrl: string | null;
  @blankToNull @IsOptional() @IsString() @MaxLength(80) source: string | null;
  @blankToNull @IsOptional() @IsString() @MaxLength(120) location: string | null;
  @IsString() @MaxLength(10_000) notes: string;
  @blankToNull @IsOptional() @IsUUID() resumeId: string | null;
  @IsIn(STATUSES) status: Status;
  @blankToNull @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }, { message: 'Enter a real date.' }) appliedAt: string | null;
}

/** `today` is the person's own date; the server may be in another time zone. */
export class StatusDto {
  @IsIn(STATUSES) status: Status;
  @Matches(DATE) @IsISO8601({ strict: true }) today: string;
}

export class TodayDto {
  @Matches(DATE) @IsISO8601({ strict: true }) today: string;
}

export class ListQuery {
  @Matches(DATE) @IsISO8601({ strict: true }) today: string;
  @IsOptional() @IsIn(STATUSES) status?: Status;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsBooleanString() followUp?: string;
}

export class SameCompanyQuery {
  @trim @Length(1, 120) company: string;
}

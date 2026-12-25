import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class LoginDto {
  @trim @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(200) email: string;
  @IsString() @MaxLength(200) password: string;
}

export class SignupDto {
  @trim @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(200) email: string;
  @trim @Length(1, 80, { message: 'Enter your name.' }) name: string;
  @Length(8, 200, { message: 'Use at least 8 characters for the password.' }) password: string;
  @IsOptional() @IsString() @MaxLength(200) inviteCode?: string;
}

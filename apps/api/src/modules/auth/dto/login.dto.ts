import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_BCRYPT_UTF8_BYTES, MaxUtf8Bytes } from './register.dto';

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254, { message: 'email must not exceed 254 characters' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'password is required' })
  @MaxUtf8Bytes(MAX_BCRYPT_UTF8_BYTES, {
    message: 'password must not exceed 72 UTF-8 bytes',
  })
  password!: string;
}

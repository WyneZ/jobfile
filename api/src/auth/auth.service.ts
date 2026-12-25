import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { DbService, isUniqueViolation } from '../db/db.service.js';
import type { LoginDto, SignupDto } from './auth.dto.js';
import { hashPassword, verifyPassword } from './password.js';

interface UserRow { id: string; email: string; name: string; password_hash: string; is_demo: boolean }

@Injectable()
export class AuthService {
  // Checked when the email is unknown, so both failures take the same time.
  private readonly decoyHash = hashPassword('no such user');

  constructor(private readonly db: DbService, private readonly jwt: JwtService) {}

  async signup(dto: SignupDto) {
    if (config.inviteCode && !sameText(dto.inviteCode ?? '', config.inviteCode)) {
      throw new ForbiddenException('That invite code is not right. Ask the person who invited you.');
    }
    try {
      const user = await this.db.row<UserRow>(
        'insert into jobfile.users (email, name, password_hash) values ($1, $2, $3) returning *',
        [dto.email, dto.name, await hashPassword(dto.password)],
      );
      return this.session(user!);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('An account with this email already exists. Log in instead.');
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.db.row<UserRow>('select * from jobfile.users where lower(email) = lower($1)', [dto.email]);
    const ok = await verifyPassword(dto.password, user?.password_hash ?? (await this.decoyHash));
    if (!user || !ok) throw new UnauthorizedException('Email or password is not right.');
    return this.session(user);
  }

  async demo() {
    const user = await this.db.row<UserRow>('select * from jobfile.users where is_demo limit 1');
    if (!user) throw new NotFoundException('The demo is not set up on this server.');
    return this.session(user);
  }

  async options() {
    const demo = await this.db.row('select 1 as found from jobfile.users where is_demo limit 1');
    return { inviteRequired: Boolean(config.inviteCode), demoAvailable: Boolean(demo) };
  }

  private async session(user: UserRow) {
    const token = await this.jwt.signAsync({ sub: user.id, demo: user.is_demo, use: 'session' }, { expiresIn: '30d' });
    return { token, user: { name: user.name, email: user.email, demo: user.is_demo } };
  }
}

function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

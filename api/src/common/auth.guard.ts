import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
  SetMetadata, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

export interface AuthUser { id: string; demo: boolean }
type AuthedRequest = Request & { user: AuthUser };

const PUBLIC = 'isPublic';
/** Marks a route that works without signing in. */
export const Public = () => SetMetadata(PUBLIC, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user,
);

/** Applied to every route, so a new route is private unless it says otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;

    const request = ctx.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Log in to continue.');
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; demo?: boolean; use: string }>(token);
      if (payload.use !== 'session') throw new Error('wrong token type');
      request.user = { id: payload.sub, demo: Boolean(payload.demo) };
    } catch {
      throw new UnauthorizedException('Your session has ended. Log in again.');
    }
    if (request.user.demo && request.method !== 'GET') {
      throw new ForbiddenException('The demo account is read-only.');
    }
    return true;
  }
}

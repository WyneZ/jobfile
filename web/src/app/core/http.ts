import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { catchError, finalize, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { SessionStore } from './session';

/** The free server sleeps when idle. After 3 seconds of waiting, say so. */
@Injectable({ providedIn: 'root' })
export class ServerWake {
  readonly slow = signal(false);
  private waiting = 0;

  track(): () => void {
    this.waiting++;
    const timer = setTimeout(() => this.slow.set(true), 3000);
    return () => {
      clearTimeout(timer);
      if (--this.waiting === 0) this.slow.set(false);
    };
  }
}

export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const done = inject(ServerWake).track();
  const token = session.token();

  return next(request.clone({
    url: environment.apiUrl + request.url,
    setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  })).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && token) {
        session.end();
        router.navigate(['/login'], { queryParams: { ended: 1 } });
      }
      return throwError(() => error);
    }),
    finalize(done),
  );
};

export const signedIn: CanActivateFn = () =>
  inject(SessionStore).user() ? true : inject(Router).createUrlTree(['/login']);

export function messageOf(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
    if (error.status === 413) return 'That file is larger than 2 MB. Export a smaller PDF and try again.';
    if (error.status === 429) return 'Too many tries. Wait a minute and try again.';
    if (error.status < 500 && typeof error.error?.message === 'string') return error.error.message;
  }
  return 'The server had a problem. Try again.';
}

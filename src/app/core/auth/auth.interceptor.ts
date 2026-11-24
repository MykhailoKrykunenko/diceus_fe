import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

const isApiRequest = (req: HttpRequest<unknown>) =>
  /(^|\/)api\//.test(req.url) && !/\/api\/auth\//.test(req.url);

/**
 * Adds the Bearer token to every API request. On a 401 the token is dropped and the request is retried
 * once with a fresh token (the mock token may have expired or the backend key may have changed).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req)) {
    return next(req);
  }
  const auth = inject(AuthService);
  const withToken = (token: string) =>
    req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return auth.token().pipe(
    switchMap((token) => next(withToken(token))),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        auth.invalidate();
        return auth.token().pipe(switchMap((token) => next(withToken(token))));
      }
      return throwError(() => error);
    }),
  );
};

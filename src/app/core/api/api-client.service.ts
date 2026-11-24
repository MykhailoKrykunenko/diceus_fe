import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, Observable, throwError } from 'rxjs';
import { NotificationService } from '../notifications/notification.service';
import { ApiError } from './api-error';

/** Base URL of the API. Empty in development: the dev server proxies /api to the backend (proxy.conf.json). */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', { factory: () => '' });

export interface RequestOptions {
  /** Query string; arrays are sent as repeated keys (?status=Open&status=Draft). Null/empty values are skipped. */
  params?: Record<string, string | number | boolean | readonly string[] | null | undefined>;
  /**
   * 'all' (default) shows every failure in a snackbar.
   * 'non-validation' leaves 422 to the caller, which shows it inline (forms).
   * 'none' shows nothing.
   */
  notify?: 'all' | 'non-validation' | 'none';
  /** Extra headers, e.g. Idempotency-Key for a write that the user may resend. */
  headers?: Record<string, string>;
}

/**
 * The single place that talks HTTP. Feature API services build on it, so errors are converted to ApiError
 * and reported (snackbar) at the service level; components never call HttpClient directly.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly notifications = inject(NotificationService);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);

  get<T>(path: string, options: RequestOptions = {}): Observable<T> {
    return this.handle(
      this.http.get<T>(this.url(path), {
        params: toParams(options.params),
        headers: options.headers,
      }),
      options,
    );
  }

  post<T>(path: string, body: unknown, options: RequestOptions = {}): Observable<T> {
    return this.handle(
      this.http.post<T>(this.url(path), body, {
        params: toParams(options.params),
        headers: options.headers,
      }),
      options,
    );
  }

  put<T>(path: string, body: unknown, options: RequestOptions = {}): Observable<T> {
    return this.handle(
      this.http.put<T>(this.url(path), body, {
        params: toParams(options.params),
        headers: options.headers,
      }),
      options,
    );
  }

  delete<T = void>(path: string, options: RequestOptions = {}): Observable<T> {
    return this.handle(
      this.http.delete<T>(this.url(path), {
        params: toParams(options.params),
        headers: options.headers,
      }),
      options,
    );
  }

  /** Multipart upload with progress events. */
  upload<T>(path: string, form: FormData, options: RequestOptions = {}): Observable<HttpEvent<T>> {
    return this.handle(
      this.http.post<T>(this.url(path), form, { reportProgress: true, observe: 'events' }),
      options,
    );
  }

  private url(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private handle<T>(request: Observable<T>, options: RequestOptions): Observable<T> {
    const notify = options.notify ?? 'all';
    return request.pipe(
      catchError((raw: unknown) => {
        const error = ApiError.from(raw);
        if (notify === 'all' || (notify === 'non-validation' && !error.isValidation)) {
          this.report(error);
        }
        return throwError(() => error);
      }),
    );
  }

  private report(error: ApiError): void {
    if (error.isValidation) {
      const messages = error.messages.map((m) => this.text(m));
      this.notifications.warning(
        messages.length > 1
          ? this.transloco.translate('common.moreErrors', {
              first: messages[0],
              count: messages.length - 1,
            })
          : messages[0],
      );
    } else {
      this.notifications.error(this.text(error.title));
    }
  }

  /** Server messages are shown as they are; fallback titles are i18n keys. */
  text(message: string): string {
    return message.startsWith('errors.http.') ? this.transloco.translate(message) : message;
  }
}

function toParams(params: RequestOptions['params']): HttpParams | undefined {
  if (!params) {
    return undefined;
  }
  let result = new HttpParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') {
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((v) => (result = result.append(key, v)));
    } else {
      result = result.set(key, String(value));
    }
  }
  return result;
}

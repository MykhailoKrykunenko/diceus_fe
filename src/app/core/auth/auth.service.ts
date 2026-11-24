import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { API_BASE_URL } from '../api/api-client.service';
import { ApiError } from '../api/api-error';
import { TokenResponse, UserDto, UserRole } from '../api/api.models';

/** Hard-coded mock users (spec 11.4); they match the users seeded by the backend. */
export interface MockUser {
  userName: string;
  displayName: string;
  role: UserRole;
}

export const MOCK_USERS: readonly MockUser[] = [
  { userName: 'alice.handler', displayName: 'Alice Handler', role: 'Handler' },
  { userName: 'ben.handler', displayName: 'Ben Handler', role: 'Handler' },
  { userName: 'carol.supervisor', displayName: 'Carol Supervisor', role: 'Supervisor' },
  { userName: 'david.manager', displayName: 'David Manager', role: 'Manager' },
];

const STORAGE_KEY = 'claims.session';
const DEFAULT_USER = MOCK_USERS[0].userName;
/** Refresh the token a minute before it expires. */
const EXPIRY_MARGIN_MS = 60_000;

interface Session {
  token: string;
  expiresAt: string;
  user: UserDto;
}

/**
 * Mock authentication: exchanges a user name for a signed JWT at POST /api/auth/token and keeps the
 * session in signals (and localStorage, so a reload keeps the selected role).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  // HttpBackend skips the interceptors, so the token request never waits for a token.
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly baseUrl = inject(API_BASE_URL);

  private readonly session = signal<Session | null>(readStoredSession());
  private pending$: Observable<string> | null = null;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly role = computed<UserRole | null>(() => this.user()?.role ?? null);
  readonly isSupervisorOrAbove = computed(
    () => this.role() === 'Supervisor' || this.role() === 'Manager',
  );
  readonly isManager = computed(() => this.role() === 'Manager');
  readonly switching = signal(false);

  readonly users = MOCK_USERS;

  /** A valid token, signing in (again) as the current or default user when needed. */
  token(): Observable<string> {
    const current = this.session();
    if (current && Date.parse(current.expiresAt) - EXPIRY_MARGIN_MS > Date.now()) {
      return of(current.token);
    }
    return this.signIn(current?.user.userName ?? DEFAULT_USER);
  }

  /** Role switcher: signs in as another mock user. */
  switchUser(userName: string): Observable<UserDto> {
    this.switching.set(true);
    return this.signIn(userName).pipe(
      map(() => this.session()!.user),
      finalize(() => this.switching.set(false)),
    );
  }

  /** Drops the token (e.g. after a 401) so the next request signs in again. */
  invalidate(): void {
    const current = this.session();
    if (current) {
      this.store({ ...current, expiresAt: new Date(0).toISOString() });
    }
  }

  private signIn(userName: string): Observable<string> {
    if (this.pending$) {
      return this.pending$;
    }
    this.pending$ = this.http
      .post<TokenResponse>(`${this.baseUrl}/api/auth/token`, { userName })
      .pipe(
        tap((response) =>
          this.store({
            token: response.accessToken,
            expiresAt: response.expiresAt,
            user: response.user,
          }),
        ),
        map((response) => response.accessToken),
        catchError((error: unknown) => throwError(() => ApiError.from(error))),
        finalize(() => (this.pending$ = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.pending$;
  }

  private store(session: Session): void {
    this.session.set(session);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Storage unavailable (private mode): the session simply lasts for this tab.
    }
  }
}

function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    return parsed?.token && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

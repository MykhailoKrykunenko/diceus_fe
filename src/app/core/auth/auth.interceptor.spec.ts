import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  it('signs in and adds the Bearer token to API calls', () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);

    http.get('/api/claims').subscribe();

    const token = backend.expectOne('/api/auth/token');
    expect(token.request.body).toEqual({ userName: 'alice.handler' });
    token.flush({
      accessToken: 'abc',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: {
        id: 'u1',
        organisationId: 'o1',
        userName: 'alice.handler',
        displayName: 'Alice',
        email: null,
        role: 'Handler',
      },
    });

    const call = backend.expectOne('/api/claims');
    expect(call.request.headers.get('Authorization')).toBe('Bearer abc');
    call.flush({});
    backend.verify();
  });

  it('leaves non-API requests alone', () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    http.get('i18n/en.json').subscribe();
    const req = backend.expectOne('i18n/en.json');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});

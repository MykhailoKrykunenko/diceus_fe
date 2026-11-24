import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { ApiClient } from './api-client.service';
import { CauseOfLossCodeDto, ClaimStatusDto, PolicyDto } from './api.models';

/** Reference data and the simulated policy lookup (spec 10.3). Reference lists are cached for the session. */
@Injectable({ providedIn: 'root' })
export class ReferenceApi {
  private readonly api = inject(ApiClient);

  private causeCodes$?: Observable<CauseOfLossCodeDto[]>;
  private statuses$?: Observable<ClaimStatusDto[]>;

  causeOfLossCodes(): Observable<CauseOfLossCodeDto[]> {
    return (this.causeCodes$ ??= this.api
      .get<CauseOfLossCodeDto[]>('/api/reference/cause-of-loss-codes')
      .pipe(shareReplay({ bufferSize: 1, refCount: false })));
  }

  claimStatuses(): Observable<ClaimStatusDto[]> {
    return (this.statuses$ ??= this.api
      .get<ClaimStatusDto[]>('/api/reference/claim-statuses')
      .pipe(shareReplay({ bufferSize: 1, refCount: false })));
  }

  /** Clears the cache, e.g. after a failed first load. */
  reset(): void {
    this.causeCodes$ = undefined;
    this.statuses$ = undefined;
  }

  searchPolicies(q: string, take = 10): Observable<PolicyDto[]> {
    return this.api.get('/api/policies/search', { params: { q, take }, notify: 'non-validation' });
  }
}

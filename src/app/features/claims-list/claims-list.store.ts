import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, debounceTime, finalize, of, switchMap, tap } from 'rxjs';
import {
  ClaimListItemDto,
  ClaimStatus,
  ListClaimsParams,
  PagedResult,
} from '../../core/api/api.models';
import { ClaimsApi } from '../../core/api/claims-api.service';
import { AuthService } from '../../core/auth/auth.service';

export interface ClaimsFilters {
  statuses: ClaimStatus[];
  lossDateFrom: Date | null;
  lossDateTo: Date | null;
  handler: string;
  causeOfLossCode: string | null;
  search: string;
}

export const EMPTY_FILTERS: ClaimsFilters = {
  statuses: [],
  lossDateFrom: null,
  lossDateTo: null,
  handler: '',
  causeOfLossCode: null,
  search: '',
};

export const PAGE_SIZES = [10, 25, 50, 100];

/**
 * Dashboard state (signals). Provided in root so filters and paging survive a trip to a claim and back.
 */
@Injectable({ providedIn: 'root' })
export class ClaimsListStore {
  private readonly api = inject(ClaimsApi);
  private readonly auth = inject(AuthService);

  readonly filters = signal<ClaimsFilters>(EMPTY_FILTERS);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly result = signal<PagedResult<ClaimListItemDto> | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly reloadTick = signal(0);

  /** First response (or failure) received: before that the empty state must not flash. */
  readonly loaded = computed(() => this.result() !== null || this.failed());
  readonly items = computed(() => this.result()?.items ?? []);
  readonly totalCount = computed(() => this.result()?.totalCount ?? 0);
  readonly hasFilters = computed(() => {
    const f = this.filters();
    return (
      f.statuses.length > 0 ||
      !!f.lossDateFrom ||
      !!f.lossDateTo ||
      !!f.handler.trim() ||
      !!f.causeOfLossCode ||
      !!f.search.trim()
    );
  });

  private readonly params = computed<ListClaimsParams>(() => {
    const f = this.filters();
    return {
      status: f.statuses,
      dateFrom: f.lossDateFrom ? startOfDay(f.lossDateFrom).toISOString() : null,
      dateTo: f.lossDateTo ? endOfDay(f.lossDateTo).toISOString() : null,
      handler: f.handler.trim() || null,
      causeOfLossCode: f.causeOfLossCode,
      search: f.search.trim() || null,
      page: this.pageIndex() + 1,
      pageSize: this.pageSize(),
    };
  });

  /** Starts loading for the lifetime of the calling component; reloads on filter, page or user change. */
  connect(destroyRef: DestroyRef): void {
    combineLatest([
      toObservable(this.params),
      toObservable(this.auth.user),
      toObservable(this.reloadTick),
    ])
      .pipe(
        debounceTime(150),
        tap(() => this.loading.set(true)),
        switchMap(([params]) =>
          this.api.list(params).pipe(
            tap(() => this.failed.set(false)),
            catchError(() => {
              this.failed.set(true);
              return of(null);
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (result) {
          this.result.set(result);
        }
      });
  }

  setFilters(filters: ClaimsFilters): void {
    this.filters.set(filters);
    this.pageIndex.set(0);
  }

  resetFilters(): void {
    this.setFilters(EMPTY_FILTERS);
  }

  setPage(pageIndex: number, pageSize: number): void {
    if (pageSize !== this.pageSize()) {
      this.pageSize.set(pageSize);
      this.pageIndex.set(0);
    } else {
      this.pageIndex.set(pageIndex);
    }
  }

  reload(): void {
    this.reloadTick.update((t) => t + 1);
  }
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

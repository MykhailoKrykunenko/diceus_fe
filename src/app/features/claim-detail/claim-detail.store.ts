import { HttpEvent, HttpEventType } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, filter, finalize, map, Observable, of, tap } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import {
  AuditEntryDto,
  ChangeStatusRequest,
  ClaimDetailDto,
  ClaimDocumentDto,
  ClaimReservesDto,
  ClaimStatus,
  ClaimStatusTransitionDto,
  PagedResult,
  PartyInput,
  ReserveSubmissionDto,
  SubmitReserveRequest,
  UploadDocumentInput,
} from '../../core/api/api.models';
import { ClaimsApi } from '../../core/api/claims-api.service';
import { ReferenceApi } from '../../core/api/reference-api.service';
import { AuthService } from '../../core/auth/auth.service';

/** How often and how long to re-read reserves while GL postings are still Pending (Hangfire runs async). */
const POSTING_POLL_MS = 2500;
const POSTING_POLL_MAX = 8;

/**
 * State of one claim screen (signals). Provided by the page component, so each visit starts clean.
 * Every write goes through here and refreshes what it affects (claim header, reserves, documents, audit).
 */
@Injectable()
export class ClaimDetailStore {
  private readonly api = inject(ClaimsApi);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly claimId = signal<string | null>(null);
  readonly claim = signal<ClaimDetailDto | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<ApiError | null>(null);

  readonly reserves = signal<ClaimReservesDto | null>(null);
  readonly reservesLoading = signal(false);

  readonly documents = signal<ClaimDocumentDto[]>([]);
  readonly documentsLoading = signal(false);
  readonly uploadProgress = signal<number | null>(null);

  readonly audit = signal<PagedResult<AuditEntryDto> | null>(null);
  readonly auditLoading = signal(false);
  readonly auditPage = signal(0);
  readonly auditPageSize = signal(20);

  /** A write is in flight: action buttons are disabled. */
  readonly busy = signal(false);

  private readonly statusMeta = toSignal(
    inject(ReferenceApi)
      .claimStatuses()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  readonly currentUserId = computed(() => this.auth.user()?.id ?? null);

  /** Allowed next statuses of this claim, with the rules from /api/reference/claim-statuses. */
  readonly transitions = computed<ClaimStatusTransitionDto[]>(() => {
    const claim = this.claim();
    if (!claim) {
      return [];
    }
    const meta = this.statusMeta().find((s) => s.status === claim.status)?.allowedTransitions ?? [];
    return claim.allowedTransitions.map(
      (to) =>
        meta.find((m) => m.toStatus === to) ?? {
          toStatus: to,
          requiredRole: null,
          requiresReason: false,
          guardCode: null,
          description: null,
        },
    );
  });

  readonly activeParties = computed(() => this.claim()?.parties.filter((p) => p.isActive) ?? []);
  readonly activeClaimantCount = computed(
    () => this.activeParties().filter((p) => p.partyRole === 'Claimant').length,
  );
  readonly openIssues = computed(
    () => this.claim()?.validationIssues.filter((i) => i.status === 'Open') ?? [],
  );
  readonly hasPendingReserves = computed(() =>
    (this.reserves()?.components ?? this.claim()?.reserves ?? []).some(
      (c) => c.pendingAmount !== 0,
    ),
  );
  readonly openReserveTotal = computed(() =>
    (this.reserves()?.components ?? this.claim()?.reserves ?? [])
      .filter((c) => c.currentAmount > 0)
      .reduce((sum, c) => sum + c.currentAmount, 0),
  );

  private pollCount = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  // ---------------------------------------------------------------- loading
  load(id: string): void {
    this.claimId.set(id);
    this.claim.set(null);
    this.reserves.set(null);
    this.documents.set([]);
    this.audit.set(null);
    this.auditPage.set(0);
    this.refreshAll();
  }

  refreshAll(): void {
    this.refreshClaim();
    this.refreshReserves();
    this.refreshDocuments();
    this.refreshAudit();
  }

  refreshClaim(): void {
    const id = this.claimId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.api
      .get(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (claim) => {
          this.claim.set(claim);
          this.loadError.set(null);
        },
        error: (error: ApiError) => this.loadError.set(error),
      });
  }

  refreshReserves(): void {
    const id = this.claimId();
    if (!id) {
      return;
    }
    this.reservesLoading.set(true);
    this.api
      .reserves(id)
      .pipe(finalize(() => this.reservesLoading.set(false)))
      .subscribe({
        next: (reserves) => {
          this.reserves.set(reserves);
          this.schedulePostingPoll(reserves);
        },
        error: () => undefined,
      });
  }

  refreshDocuments(): void {
    const id = this.claimId();
    if (!id) {
      return;
    }
    this.documentsLoading.set(true);
    this.api
      .documents(id)
      .pipe(finalize(() => this.documentsLoading.set(false)))
      .subscribe({ next: (docs) => this.documents.set(docs), error: () => undefined });
  }

  refreshAudit(): void {
    const id = this.claimId();
    if (!id) {
      return;
    }
    this.auditLoading.set(true);
    this.api
      .audit(id, this.auditPage() + 1, this.auditPageSize())
      .pipe(finalize(() => this.auditLoading.set(false)))
      .subscribe({ next: (page) => this.audit.set(page), error: () => undefined });
  }

  setAuditPage(pageIndex: number, pageSize: number): void {
    this.auditPage.set(pageSize === this.auditPageSize() ? pageIndex : 0);
    this.auditPageSize.set(pageSize);
    this.refreshAudit();
  }

  /** Fresh SAS / signed links (they expire after an hour), then the link of one document. */
  downloadUrl(documentId: string): Observable<string | null> {
    return this.api.documents(this.claimId()!).pipe(
      tap((docs) => this.documents.set(docs)),
      map((docs) => docs.find((d) => d.id === documentId)?.downloadUrl ?? null),
    );
  }

  // ---------------------------------------------------------------- writes
  changeStatus(request: ChangeStatusRequest): Observable<unknown> {
    return this.write(
      this.api.changeStatus(this.claimId()!, request, { notify: 'non-validation' }),
      ['claim', 'audit'],
    );
  }

  updateNotes(notes: string | null): Observable<unknown> {
    return this.write(this.api.updateNotes(this.claimId()!, notes), ['claim', 'audit']);
  }

  linkPolicy(policyId: string): Observable<unknown> {
    return this.write(this.api.linkPolicy(this.claimId()!, policyId), ['claim', 'audit']);
  }

  acknowledgeIssue(issueId: string, note: string): Observable<unknown> {
    return this.write(this.api.acknowledgeIssue(this.claimId()!, issueId, note), [
      'claim',
      'audit',
    ]);
  }

  addParty(party: PartyInput): Observable<unknown> {
    return this.write(this.api.addParty(this.claimId()!, party, { notify: 'non-validation' }), [
      'claim',
      'audit',
    ]);
  }

  removeParty(partyId: string): Observable<unknown> {
    return this.write(this.api.removeParty(this.claimId()!, partyId), ['claim', 'audit']);
  }

  submitReserve(request: SubmitReserveRequest): Observable<ReserveSubmissionDto> {
    return this.write(
      this.api.submitReserve(this.claimId()!, request, { notify: 'non-validation' }),
      ['claim', 'reserves', 'audit'],
    );
  }

  approveReserve(txnId: string): Observable<unknown> {
    return this.write(this.api.approveReserve(this.claimId()!, txnId), [
      'claim',
      'reserves',
      'audit',
    ]);
  }

  rejectReserve(txnId: string, reason: string): Observable<unknown> {
    return this.write(this.api.rejectReserve(this.claimId()!, txnId, reason), [
      'claim',
      'reserves',
      'audit',
    ]);
  }

  retractReserve(txnId: string): Observable<unknown> {
    return this.write(this.api.retractReserve(this.claimId()!, txnId), [
      'claim',
      'reserves',
      'audit',
    ]);
  }

  retryPosting(txnId: string): Observable<unknown> {
    return this.write(this.api.retryPosting(this.claimId()!, txnId), ['reserves', 'audit']);
  }

  setReserveLimitOverride(): Observable<unknown> {
    return this.write(this.api.setReserveLimitOverride(this.claimId()!), [
      'claim',
      'reserves',
      'audit',
    ]);
  }

  /** Multipart upload; progress (0–100) is published in uploadProgress. Completes with the new document. */
  upload(input: UploadDocumentInput): Observable<ClaimDocumentDto> {
    this.uploadProgress.set(0);
    return this.write(
      this.api.uploadDocument(this.claimId()!, input).pipe(
        tap((event: HttpEvent<ClaimDocumentDto>) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.uploadProgress.set(Math.round((100 * event.loaded) / event.total));
          }
        }),
        filter((event) => event.type === HttpEventType.Response),
        map((event) => (event as { body: ClaimDocumentDto }).body),
        finalize(() => this.uploadProgress.set(null)),
      ),
      ['claim', 'documents', 'audit'],
    );
  }

  // ---------------------------------------------------------------- helpers
  private write<T>(
    request: Observable<T>,
    refresh: ('claim' | 'reserves' | 'documents' | 'audit')[],
  ): Observable<T> {
    this.busy.set(true);
    return request.pipe(
      tap(() => {
        if (refresh.includes('claim')) this.refreshClaim();
        if (refresh.includes('reserves')) this.refreshReserves();
        if (refresh.includes('documents')) this.refreshDocuments();
        if (refresh.includes('audit')) {
          this.auditPage.set(0);
          this.refreshAudit();
        }
      }),
      finalize(() => this.busy.set(false)),
    );
  }

  /** GL postings run in Hangfire; re-read reserves a few times until none is Pending. */
  private schedulePostingPoll(reserves: ClaimReservesDto): void {
    const pending = reserves.transactions.some(
      (t) =>
        t.postingStatus === 'Pending' &&
        (t.approvalStatus === 'Approved' || t.approvalStatus === 'AutoApproved'),
    );
    this.stopPolling();
    if (!pending) {
      this.pollCount = 0;
      return;
    }
    if (this.pollCount >= POSTING_POLL_MAX) {
      return;
    }
    this.pollCount++;
    this.pollTimer = setTimeout(() => {
      this.refreshReserves();
      this.refreshAudit();
    }, POSTING_POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  /** True when the current user may move the claim to this status (role rule only; guards run on the server). */
  roleAllows(transition: ClaimStatusTransitionDto): boolean {
    const required = transition.requiredRole;
    if (!required) {
      return true;
    }
    const order = { Handler: 0, Supervisor: 1, Manager: 2 } as const;
    const role = this.auth.role();
    return !!role && order[role] >= order[required];
  }

  isStatus(...statuses: ClaimStatus[]): boolean {
    const s = this.claim()?.status;
    return !!s && statuses.includes(s);
  }
}

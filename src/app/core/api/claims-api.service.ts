import { HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, RequestOptions } from './api-client.service';
import {
  AuditEntryDto,
  ChangeStatusRequest,
  ClaimCreatedDto,
  ClaimDetailDto,
  ClaimDocumentDto,
  ClaimListItemDto,
  ClaimPartyDto,
  ClaimReservesDto,
  ClaimStatusChangedDto,
  CreateClaimCommand,
  ListClaimsParams,
  PagedResult,
  PartyInput,
  ReserveSubmissionDto,
  ReserveTransactionDto,
  SubmitReserveRequest,
  UploadDocumentInput,
  ValidationIssueDto,
} from './api.models';

type Notify = Pick<RequestOptions, 'notify' | 'headers'>;

/** /api/claims and its sub-resources (spec 10.1, 10.2). */
@Injectable({ providedIn: 'root' })
export class ClaimsApi {
  private readonly api = inject(ApiClient);

  list(params: ListClaimsParams): Observable<PagedResult<ClaimListItemDto>> {
    return this.api.get('/api/claims', { params: { ...params } });
  }

  get(id: string): Observable<ClaimDetailDto> {
    return this.api.get(`/api/claims/${id}`);
  }

  create(command: CreateClaimCommand, options: Notify = {}): Observable<ClaimCreatedDto> {
    return this.api.post('/api/claims', command, options);
  }

  changeStatus(
    id: string,
    request: ChangeStatusRequest,
    options: Notify = {},
  ): Observable<ClaimStatusChangedDto> {
    return this.api.put(`/api/claims/${id}/status`, request, options);
  }

  updateNotes(id: string, notes: string | null): Observable<void> {
    return this.api.put(`/api/claims/${id}/notes`, { notes });
  }

  linkPolicy(id: string, policyId: string): Observable<ValidationIssueDto[]> {
    return this.api.put(`/api/claims/${id}/policy`, { policyId });
  }

  validate(id: string): Observable<ValidationIssueDto[]> {
    return this.api.post(`/api/claims/${id}/validate`, {});
  }

  acknowledgeIssue(id: string, issueId: string, note: string): Observable<ValidationIssueDto> {
    return this.api.post(`/api/claims/${id}/validation-issues/${issueId}/acknowledge`, { note });
  }

  setReserveLimitOverride(id: string): Observable<void> {
    return this.api.post(`/api/claims/${id}/reserve-limit-override`, {});
  }

  audit(id: string, page: number, pageSize: number): Observable<PagedResult<AuditEntryDto>> {
    return this.api.get(`/api/claims/${id}/audit`, { params: { page, pageSize } });
  }

  // ---------------------------------------------------------------- parties
  addParty(id: string, party: PartyInput, options: Notify = {}): Observable<ClaimPartyDto> {
    return this.api.post(`/api/claims/${id}/parties`, party, options);
  }

  removeParty(id: string, partyId: string): Observable<void> {
    return this.api.delete(`/api/claims/${id}/parties/${partyId}`);
  }

  // ---------------------------------------------------------------- reserves
  reserves(id: string): Observable<ClaimReservesDto> {
    return this.api.get(`/api/claims/${id}/reserves`);
  }

  submitReserve(
    id: string,
    request: SubmitReserveRequest,
    options: Notify = {},
  ): Observable<ReserveSubmissionDto> {
    return this.api.post(`/api/claims/${id}/reserves`, request, options);
  }

  approveReserve(id: string, txnId: string): Observable<ReserveTransactionDto> {
    return this.api.post(`/api/claims/${id}/reserves/${txnId}/approve`, {});
  }

  rejectReserve(
    id: string,
    txnId: string,
    rejectionReason: string,
  ): Observable<ReserveTransactionDto> {
    return this.api.post(`/api/claims/${id}/reserves/${txnId}/reject`, { rejectionReason });
  }

  retractReserve(id: string, txnId: string): Observable<ReserveTransactionDto> {
    return this.api.post(`/api/claims/${id}/reserves/${txnId}/retract`, {});
  }

  retryPosting(id: string, txnId: string): Observable<ReserveTransactionDto> {
    return this.api.post(`/api/claims/${id}/reserves/${txnId}/retry-posting`, {});
  }

  // ---------------------------------------------------------------- documents
  documents(id: string): Observable<ClaimDocumentDto[]> {
    return this.api.get(`/api/claims/${id}/documents`);
  }

  uploadDocument(id: string, input: UploadDocumentInput): Observable<HttpEvent<ClaimDocumentDto>> {
    const form = new FormData();
    form.append('file', input.file, input.file.name);
    form.append('documentType', input.documentType);
    if (input.notes) {
      form.append('notes', input.notes);
    }
    return this.api.upload(`/api/claims/${id}/documents`, form);
  }
}

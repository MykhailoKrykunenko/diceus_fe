/**
 * Typed contract of the Claims Module API (mirrors the backend DTOs in Swagger: /swagger/v1/swagger.json).
 * Enums travel as strings (JsonStringEnumConverter on the backend). Dates travel as ISO-8601 strings.
 */

// ---------------------------------------------------------------- enums
export const CLAIM_STATUSES = [
  'Draft',
  'Open',
  'UnderInvestigation',
  'PendingPayment',
  'Closed',
  'Reopened',
  'Withdrawn',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_SEVERITIES = ['Minor', 'Standard', 'Critical', 'Catastrophic'] as const;
export type ClaimSeverity = (typeof CLAIM_SEVERITIES)[number];

export const PARTY_ROLES = ['Claimant', 'Insured', 'ThirdParty', 'Witness', 'Attorney'] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

export const PARTY_TYPES = ['Person', 'Company'] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const ASSET_TYPES = ['Vehicle', 'Property', 'Person', 'Equipment', 'Other'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const RESERVE_COMPONENTS = [
  'Indemnity',
  'Expense',
  'ALAE',
  'SubrogationRecoverable',
] as const;
export type ReserveComponentType = (typeof RESERVE_COMPONENTS)[number];

export const RESERVE_TRANSACTION_TYPES = ['Add', 'Adjust', 'Reverse'] as const;
export type ReserveTransactionType = (typeof RESERVE_TRANSACTION_TYPES)[number];

export type ReserveApprovalStatus =
  'AutoApproved' | 'PendingApproval' | 'Approved' | 'Rejected' | 'Cancelled';
export type ReserveComponentStatus = 'Active' | 'Closed';
export type GlPostingStatus = 'NotQueued' | 'Pending' | 'Posted' | 'Failed' | 'Cancelled';

export const DOCUMENT_TYPES = [
  'PoliceReport',
  'MedicalReport',
  'Invoice',
  'Photo',
  'Estimate',
  'Correspondence',
  'Other',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type PerilCategory =
  'Property' | 'Auto' | 'Liability' | 'Weather' | 'Equipment' | 'Crime' | 'General';
export type PolicyStatus = 'Active' | 'Expired' | 'Cancelled';
export type UserRole = 'Handler' | 'Supervisor' | 'Manager';
export type ValidationSeverity = 'Warning' | 'Critical';
export type ValidationIssueStatus = 'Open' | 'Acknowledged' | 'Resolved';

// ---------------------------------------------------------------- common
export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

// ---------------------------------------------------------------- auth
export interface UserDto {
  id: string;
  organisationId: string;
  userName: string;
  displayName: string;
  email: string | null;
  role: UserRole;
}

export interface TokenResponse {
  accessToken: string;
  expiresAt: string;
  user: UserDto;
}

// ---------------------------------------------------------------- reference data
export interface CauseOfLossCodeDto {
  id: string;
  code: string;
  name: string;
  perilCategory: PerilCategory;
  description: string | null;
  sortOrder: number;
}

export interface ClaimStatusTransitionDto {
  toStatus: ClaimStatus;
  requiredRole: UserRole | null;
  requiresReason: boolean;
  guardCode: string | null;
  description: string | null;
}

export interface ClaimStatusDto {
  status: ClaimStatus;
  allowedTransitions: ClaimStatusTransitionDto[];
}

export interface PolicyDto {
  id: string;
  policyNumber: string;
  clientName: string;
  /** yyyy-MM-dd */
  effectiveDate: string;
  /** yyyy-MM-dd */
  expirationDate: string;
  status: PolicyStatus;
  coverageTypes: string[];
}

// ---------------------------------------------------------------- claims
export interface ClaimListItemDto {
  id: string;
  claimNumber: string;
  policyNumber: string | null;
  clientName: string | null;
  lossDate: string;
  causeOfLossCode: string;
  causeOfLossName: string;
  status: ClaimStatus;
  severity: ClaimSeverity | null;
  reportedDate: string;
  assignedHandlerId: string | null;
  assignedHandlerName: string | null;
  totalReserves: number;
}

export interface ListClaimsParams {
  status?: ClaimStatus[];
  dateFrom?: string | null;
  dateTo?: string | null;
  handler?: string | null;
  causeOfLossCode?: string | null;
  search?: string | null;
  page: number;
  pageSize: number;
}

export interface LossEventDto {
  lossDate: string;
  lossDescription: string;
  lossLocation: string | null;
  causeOfLossCode: string;
  causeOfLossName: string;
  perilCategory: PerilCategory;
  estimatedLossAmount: number | null;
  reportDate: string;
  policeReportNumber: string | null;
}

export interface ClaimPartyDto {
  id: string;
  partyRole: PartyRole;
  partyType: PartyType;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface RiskObjectDto {
  id: string;
  assetType: AssetType;
  assetDescription: string;
  damageDescription: string | null;
  assetReference: string | null;
  isPrimary: boolean;
}

export interface ValidationIssueDto {
  id: string;
  ruleCode: string;
  field: string | null;
  severity: ValidationSeverity;
  message: string;
  status: ValidationIssueStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
}

export interface ReserveComponentSummaryDto {
  id: string;
  component: ReserveComponentType;
  currentAmount: number;
  pendingAmount: number;
  status: ReserveComponentStatus;
}

export interface DocumentSummaryDto {
  id: string;
  documentType: DocumentType;
  documentName: string;
  contentType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedByUserId: string | null;
}

export interface AuditEntryDto {
  id: string;
  eventType: string;
  description: string;
  oldValue: string | null;
  newValue: string | null;
  relatedEntityId: string | null;
  relatedEntityType: string | null;
  correlationId: string | null;
  createdAt: string;
  createdByUserId: string | null;
  createdByName: string | null;
}

export interface ClaimDetailDto {
  id: string;
  claimNumber: string;
  status: ClaimStatus;
  severity: ClaimSeverity | null;
  claimType: string | null;
  policyId: string | null;
  policyNumber: string | null;
  clientName: string | null;
  policyEffectiveDate: string | null;
  policyExpirationDate: string | null;
  reportedDate: string;
  assignedHandlerId: string | null;
  assignedHandlerName: string | null;
  closedAt: string | null;
  closureReason: string | null;
  reserveLimitOverride: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string | null;
  rowVer: string;
  lossEvent: LossEventDto;
  parties: ClaimPartyDto[];
  riskObjects: RiskObjectDto[];
  validationIssues: ValidationIssueDto[];
  reserves: ReserveComponentSummaryDto[];
  documents: DocumentSummaryDto[];
  allowedTransitions: ClaimStatus[];
  recentAudit: AuditEntryDto[];
}

export interface PartyInput {
  partyRole: PartyRole;
  partyType: PartyType;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

export interface RiskObjectInput {
  assetType: AssetType;
  assetDescription: string;
  damageDescription: string | null;
  assetReference: string | null;
  isPrimary: boolean;
}

export interface InitialReserveInput {
  component: ReserveComponentType;
  amount: number;
  changeReason: string | null;
}

export interface CreateClaimCommand {
  policyId: string | null;
  lossDate: string;
  lossDescription: string;
  causeOfLossCode: string;
  lossLocation: string | null;
  estimatedLossAmount: number | null;
  policeReportNumber: string | null;
  severity: ClaimSeverity;
  notes: string | null;
  parties: PartyInput[];
  riskObjects: RiskObjectInput[];
  initialReserve: InitialReserveInput | null;
}

export interface ClaimCreatedDto {
  id: string;
  claimNumber: string;
  status: ClaimStatus;
  validationIssues: ValidationIssueDto[];
  initialReserve: ReserveSubmissionDto | null;
}

export interface ChangeStatusRequest {
  targetStatus: ClaimStatus;
  reason: string | null;
  confirmOpenReserves: boolean;
}

export interface ClaimStatusChangedDto {
  claimId: string;
  status: ClaimStatus;
  allowedTransitions: ClaimStatus[];
}

// ---------------------------------------------------------------- reserves
export interface ReserveTransactionDto {
  id: string;
  reserveComponentId: string;
  claimId: string;
  component: ReserveComponentType;
  transactionType: ReserveTransactionType;
  amount: number;
  previousBalance: number | null;
  newBalance: number | null;
  approvalStatus: ReserveApprovalStatus;
  requiredApprovalRole: UserRole | null;
  changeReason: string;
  submittedByUserId: string | null;
  submittedByName: string | null;
  approvedByUserId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedByUserId: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  postingStatus: GlPostingStatus;
  postingJobId: string | null;
  postedAt: string | null;
  changeSequence: number;
  idempotencyKey: string;
  createdAt: string;
}

export interface ClaimReservesDto {
  components: ReserveComponentSummaryDto[];
  totalApproved: number;
  totalPending: number;
  reserveLimitOverride: boolean;
  transactions: ReserveTransactionDto[];
}

export interface SubmitReserveRequest {
  component: ReserveComponentType;
  amount: number | null;
  changeReason: string;
  transactionType: ReserveTransactionType;
}

export interface ReserveSubmissionDto {
  transaction: ReserveTransactionDto;
  warnings: string[];
}

// ---------------------------------------------------------------- documents
export interface ClaimDocumentDto {
  id: string;
  documentType: DocumentType;
  documentName: string;
  contentType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedByUserId: string | null;
  uploadedByName: string | null;
  notes: string | null;
  blobPath: string;
  /** Read-only link valid for one hour (SAS or a signed local link). */
  downloadUrl: string | null;
}

export interface UploadDocumentInput {
  file: File;
  documentType: DocumentType;
  notes: string | null;
}

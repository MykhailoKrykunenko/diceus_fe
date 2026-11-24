import { ClaimPartyDto, ClaimStatus, PartyInput } from '../../core/api/api.models';

/**
 * Fallback for values that have no entry in en.json:
 * "UnderInvestigation" → "Under Investigation"; "GL_POSTING_SIMULATED" → "GL posting simulated".
 */
export function humanize(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  if (value.includes('_')) {
    const words = value.toLowerCase().split('_');
    return words
      .map((w, i) =>
        w === 'gl' || w === 'sla' ? w.toUpperCase() : i === 0 ? w[0].toUpperCase() + w.slice(1) : w,
      )
      .join(' ');
  }
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

export function partyName(
  party: Pick<ClaimPartyDto | PartyInput, 'partyType' | 'firstName' | 'lastName' | 'companyName'>,
): string {
  if (party.partyType === 'Company') {
    return party.companyName?.trim() || '—';
  }
  return [party.firstName, party.lastName].filter((p) => p?.trim()).join(' ') || '—';
}

/** CSS custom property for a status colour (defined in styles.scss). */
export function statusColorVar(status: ClaimStatus): string {
  return `var(--status-${status.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()})`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

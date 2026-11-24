import {
  AbstractControl,
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import {
  AssetType,
  CauseOfLossCodeDto,
  ClaimSeverity,
  CreateClaimCommand,
  PartyInput,
  PolicyDto,
  ReserveComponentType,
  RiskObjectInput,
} from '../../core/api/api.models';
import { allowsNegative } from '../../shared/domain/reserve-authority';

export const MIN_DESCRIPTION_LENGTH = 20;

// ---------------------------------------------------------------- validators
/** BR-C-01: the loss cannot be in the future (one minute of clock skew allowed). */
export const notInFuture: ValidatorFn = (control) => {
  const value = control.value as Date | null;
  return value instanceof Date && value.getTime() > Date.now() + 60_000 ? { future: true } : null;
};

/** Loss date (day) plus optional time of day. */
export function combineLossDateTime(day: Date | null, time: Date | null): Date | null {
  if (!day) {
    return null;
  }
  const result = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  if (time) {
    result.setHours(time.getHours(), time.getMinutes(), 0, 0);
  }
  return result;
}

/** BR-C-01 on the combined date and time. */
export const lossNotInFuture: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const { lossDate, lossTime } = (group as Step1Form).getRawValue();
  const when = combineLossDateTime(lossDate, lossTime);
  return when && when.getTime() > Date.now() + 60_000 ? { lossFuture: true } : null;
};

/** The autocomplete must hold a picked option, not free text. */
export const mustBeOption: ValidatorFn = (control) =>
  control.value && typeof control.value === 'object'
    ? null
    : control.value
      ? { notAnOption: true }
      : null;

/** BR-C-03 / BR-P-01: at least one Claimant. */
export const claimantRequired: ValidatorFn = (control) =>
  ((control.value as PartyInput[]) ?? []).some((p) => p.partyRole === 'Claimant')
    ? null
    : { claimantRequired: true };

/** A policy must be picked unless "Unknown policy" is on. */
export const policyOrUnknown: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const { unknownPolicy, policy } = (group as Step1Form).getRawValue();
  return unknownPolicy || policy ? null : { policyRequired: true };
};

/** BR-R-01: amounts must be > 0, except SubrogationRecoverable (any non-zero value). */
export const reserveAmountValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const { include, component, amount } = (group as Step3Form).getRawValue();
  if (!include) {
    return null;
  }
  if (amount === null || Number.isNaN(amount)) {
    return { amountRequired: true };
  }
  if (allowsNegative(component) ? amount === 0 : amount <= 0) {
    return { amountNotPositive: true };
  }
  return null;
};

// ---------------------------------------------------------------- forms
export type Step1Form = FormGroup<{
  unknownPolicy: FormControl<boolean>;
  policy: FormControl<PolicyDto | null>;
  lossDate: FormControl<Date | null>;
  lossTime: FormControl<Date | null>;
  causeOfLoss: FormControl<CauseOfLossCodeDto | string | null>;
  lossDescription: FormControl<string>;
  lossLocation: FormControl<string>;
  estimatedLossAmount: FormControl<number | null>;
  severity: FormControl<ClaimSeverity>;
  policeReportNumber: FormControl<string>;
}>;

export type Step2Form = FormGroup<{
  parties: FormControl<PartyInput[]>;
  riskObjects: FormControl<RiskObjectInput[]>;
}>;

export type Step3Form = FormGroup<{
  include: FormControl<boolean>;
  component: FormControl<ReserveComponentType>;
  amount: FormControl<number | null>;
  changeReason: FormControl<string>;
}>;

export type RiskObjectForm = FormGroup<{
  assetType: FormControl<AssetType>;
  assetDescription: FormControl<string>;
  damageDescription: FormControl<string>;
  assetReference: FormControl<string>;
}>;

export function createStep1(): Step1Form {
  return new FormGroup(
    {
      unknownPolicy: new FormControl(false, { nonNullable: true }),
      policy: new FormControl<PolicyDto | null>(null),
      lossDate: new FormControl<Date | null>(null, [Validators.required, notInFuture]),
      lossTime: new FormControl<Date | null>(null),
      causeOfLoss: new FormControl<CauseOfLossCodeDto | string | null>(null, [
        Validators.required,
        mustBeOption,
      ]),
      lossDescription: new FormControl('', {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.minLength(MIN_DESCRIPTION_LENGTH),
          Validators.maxLength(4000),
        ],
      }),
      lossLocation: new FormControl('', {
        nonNullable: true,
        validators: Validators.maxLength(500),
      }),
      estimatedLossAmount: new FormControl<number | null>(null, [Validators.min(0)]),
      severity: new FormControl<ClaimSeverity>('Standard', { nonNullable: true }),
      policeReportNumber: new FormControl('', {
        nonNullable: true,
        validators: Validators.maxLength(100),
      }),
    },
    { validators: [policyOrUnknown, lossNotInFuture] },
  );
}

export function createStep2(): Step2Form {
  return new FormGroup({
    parties: new FormControl<PartyInput[]>([], { nonNullable: true, validators: claimantRequired }),
    riskObjects: new FormControl<RiskObjectInput[]>([], { nonNullable: true }),
  });
}

export function createStep3(): Step3Form {
  return new FormGroup(
    {
      include: new FormControl(false, { nonNullable: true }),
      component: new FormControl<ReserveComponentType>('Indemnity', { nonNullable: true }),
      amount: new FormControl<number | null>(null),
      changeReason: new FormControl('', {
        nonNullable: true,
        validators: Validators.maxLength(500),
      }),
    },
    { validators: reserveAmountValidator },
  );
}

export function createRiskObjectForm(): RiskObjectForm {
  return new FormGroup({
    assetType: new FormControl<AssetType>('Vehicle', { nonNullable: true }),
    assetDescription: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
    damageDescription: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(4000),
    }),
    assetReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(255),
    }),
  });
}

const blankToNull = (v: string) => (v.trim() ? v.trim() : null);

export function toRiskObjectInput(form: RiskObjectForm, isPrimary: boolean): RiskObjectInput {
  const v = form.getRawValue();
  return {
    assetType: v.assetType,
    assetDescription: v.assetDescription.trim(),
    damageDescription: blankToNull(v.damageDescription),
    assetReference: blankToNull(v.assetReference),
    isPrimary,
  };
}

export function toCreateCommand(
  step1: Step1Form,
  step2: Step2Form,
  step3: Step3Form,
): CreateClaimCommand {
  const s1 = step1.getRawValue();
  const s2 = step2.getRawValue();
  const s3 = step3.getRawValue();
  const cause = s1.causeOfLoss as CauseOfLossCodeDto;
  return {
    policyId: s1.unknownPolicy ? null : (s1.policy?.id ?? null),
    lossDate: combineLossDateTime(s1.lossDate, s1.lossTime)!.toISOString(),
    lossDescription: s1.lossDescription.trim(),
    causeOfLossCode: cause.code,
    lossLocation: blankToNull(s1.lossLocation),
    estimatedLossAmount: s1.estimatedLossAmount,
    policeReportNumber: blankToNull(s1.policeReportNumber),
    severity: s1.severity,
    notes: null,
    parties: s2.parties,
    riskObjects: s2.riskObjects,
    initialReserve:
      s3.include && s3.amount !== null && !s1.unknownPolicy
        ? { component: s3.component, amount: s3.amount, changeReason: blankToNull(s3.changeReason) }
        : null,
  };
}

/** Policy coverage check for the indicator (BR-C-02): 'in' | 'out' (date outside / policy expired) | null. */
export function policyCoverage(
  policy: PolicyDto | null,
  lossDate: Date | null,
): 'in' | 'out' | null {
  if (!policy) {
    return null;
  }
  if (policy.status !== 'Active' && !lossDate) {
    return 'out';
  }
  if (!lossDate) {
    return null;
  }
  const day = toIsoDay(lossDate);
  return day >= policy.effectiveDate && day <= policy.expirationDate ? 'in' : 'out';
}

function toIsoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Which step a server-side field error belongs to (keys come from the backend validators). */
export function stepForField(field: string): 0 | 1 | 2 {
  const f = field.toLowerCase();
  if (f.startsWith('parties') || f.startsWith('claimparties') || f.startsWith('riskobjects')) {
    return 1;
  }
  if (f.startsWith('initialreserve') || f.startsWith('reserve')) {
    return 2;
  }
  return 0;
}

/** Form control (step 1) that shows a server error for a backend field name. */
export const STEP1_FIELD_CONTROLS: Record<string, keyof Step1Form['controls']> = {
  lossdate: 'lossDate',
  lossdescription: 'lossDescription',
  causeoflosscode: 'causeOfLoss',
  losslocation: 'lossLocation',
  estimatedlossamount: 'estimatedLossAmount',
  policyid: 'policy',
  policereportnumber: 'policeReportNumber',
  severity: 'severity',
};

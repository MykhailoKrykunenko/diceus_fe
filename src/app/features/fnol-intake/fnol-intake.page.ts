import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { MatTimepickerModule } from '@angular/material/timepicker';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, filter, map, merge, of, startWith } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import {
  ASSET_TYPES,
  CauseOfLossCodeDto,
  CLAIM_SEVERITIES,
  PolicyDto,
  RESERVE_COMPONENTS,
} from '../../core/api/api.models';
import { ClaimsApi } from '../../core/api/claims-api.service';
import { ReferenceApi } from '../../core/api/reference-api.service';
import { NotificationService } from '../../core/notifications/notification.service';
import { partyName } from '../../shared/domain/labels';
import { allowsNegative, thresholdInfo } from '../../shared/domain/reserve-authority';
import { createPartyForm, toPartyInput } from '../../shared/forms/party-form';
import { PartyFieldsComponent } from '../../shared/forms/party-fields.component';
import { PolicySearchComponent } from '../../shared/forms/policy-search.component';
import { DialogsService } from '../../shared/ui/dialogs.service';
import { LabelPipe } from '../../shared/ui/label.pipe';
import {
  createRiskObjectForm,
  createStep1,
  createStep2,
  createStep3,
  combineLossDateTime,
  MIN_DESCRIPTION_LENGTH,
  policyCoverage,
  STEP1_FIELD_CONTROLS,
  stepForField,
  toCreateCommand,
  toRiskObjectInput,
} from './fnol-form';

/** Multi-step FNOL intake (spec 5.2, 11.2). All data is sent in one POST /api/claims. */
@Component({
  selector: 'app-fnol-intake-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    DatePipe,
    CurrencyPipe,
    MatStepperModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    MatDatepickerModule,
    MatTimepickerModule,
    MatSlideToggleModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    LabelPipe,
    PartyFieldsComponent,
    PolicySearchComponent,
  ],
  templateUrl: './fnol-intake.page.html',
  styleUrl: './fnol-intake.page.scss',
})
export class FnolIntakePage {
  private readonly claimsApi = inject(ClaimsApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly dialogs = inject(DialogsService);
  private readonly transloco = inject(TranslocoService);

  private readonly stepper = viewChild.required(MatStepper);
  private readonly policySearch = viewChild(PolicySearchComponent);

  protected readonly severities = CLAIM_SEVERITIES;
  protected readonly assetTypes = ASSET_TYPES;
  protected readonly reserveComponents = RESERVE_COMPONENTS;
  protected readonly minDescription = MIN_DESCRIPTION_LENGTH;
  protected readonly partyName = partyName;
  protected readonly now = new Date();

  protected readonly step1 = createStep1();
  protected readonly step2 = createStep2();
  protected readonly step3 = createStep3();

  /** Inline "Add party" / "Add risk object" rows. */
  protected readonly partyDraft = signal(createPartyForm());
  protected readonly partyDraftOpen = signal(false);
  protected readonly partyDraftSubmitted = signal(false);
  protected readonly riskDraft = signal(createRiskObjectForm());
  protected readonly riskDraftOpen = signal(false);

  protected readonly submitting = signal(false);
  /** Server-side errors shown at the top of each step. */
  protected readonly stepErrors = signal<[string[], string[], string[]]>([[], [], []]);
  /** One key per intake, so a resend after a network hiccup does not create a second claim. */
  private idempotencyKey = crypto.randomUUID();

  // ---------------------------------------------------------------- reactive views of the forms
  private readonly s1 = toSignal(
    this.step1.valueChanges.pipe(map(() => this.step1.getRawValue())),
    {
      initialValue: this.step1.getRawValue(),
    },
  );
  private readonly s2 = toSignal(
    this.step2.valueChanges.pipe(map(() => this.step2.getRawValue())),
    {
      initialValue: this.step2.getRawValue(),
    },
  );
  private readonly s3 = toSignal(
    this.step3.valueChanges.pipe(map(() => this.step3.getRawValue())),
    {
      initialValue: this.step3.getRawValue(),
    },
  );
  private readonly formStatus = toSignal(
    merge(this.step1.statusChanges, this.step2.statusChanges, this.step3.statusChanges).pipe(
      startWith(null),
      map(() => ({ s1: this.step1.valid, s2: this.step2.valid, s3: this.step3.valid })),
    ),
    { requireSync: true },
  );

  protected readonly policy = computed(() => (this.s1().unknownPolicy ? null : this.s1().policy));
  protected readonly lossDateTime = computed(() =>
    combineLossDateTime(this.s1().lossDate, this.s1().lossTime),
  );
  protected readonly coverage = computed(() => policyCoverage(this.policy(), this.s1().lossDate));
  protected readonly descriptionLength = computed(() => this.s1().lossDescription.trim().length);
  protected readonly parties = computed(() => this.s2().parties);
  protected readonly riskObjects = computed(() => this.s2().riskObjects);
  protected readonly hasClaimant = computed(() =>
    this.parties().some((p) => p.partyRole === 'Claimant'),
  );
  protected readonly threshold = computed(() =>
    this.s3().include ? thresholdInfo(this.s3().amount) : null,
  );
  protected readonly negativeAllowed = computed(() => allowsNegative(this.s3().component));
  protected readonly cause = computed(() => {
    const c = this.s1().causeOfLoss;
    return c && typeof c === 'object' ? c : null;
  });
  protected readonly canCreate = computed(
    () =>
      this.formStatus().s1 && this.formStatus().s2 && this.formStatus().s3 && !this.submitting(),
  );

  /** First reason the step cannot be left (tooltip on the disabled Next button); null when the step is valid. */
  protected readonly step1Blocker = computed(() => {
    this.formStatus();
    return this.firstStep1Error();
  });
  protected readonly step2Blocker = computed(() => {
    this.formStatus();
    return this.step2.controls.parties.hasError('claimantRequired')
      ? this.transloco.translate('fnol.step2.claimantRequired')
      : null;
  });
  protected readonly createBlocker = computed(() => {
    if (this.submitting()) {
      return null;
    }
    const s3 = this.formStatus().s3
      ? null
      : this.transloco.translate(
          this.step3.hasError('amountRequired')
            ? 'detail.addReserve.amountRequired'
            : 'fnol.step3.amountPositive',
        );
    return this.step1Blocker() ?? this.step2Blocker() ?? s3;
  });

  /** Non-blocking warnings the backend will raise (spec 5.4); confirmed in a dialog before submit. */
  protected readonly warnings = computed(() => {
    const t = (key: string) => this.transloco.translate(key);
    const list: string[] = [];
    if (this.s1().unknownPolicy) {
      list.push(t('fnol.warnings.noPolicy'));
    } else if (this.coverage() === 'out') {
      list.push(t('fnol.warnings.outsidePolicy'));
    }
    if (this.riskObjects().length === 0) {
      list.push(t('fnol.warnings.noRiskObjects'));
    }
    return list;
  });

  // ---------------------------------------------------------------- cause of loss (searchable dropdown)
  private readonly causeCodes = toSignal(
    inject(ReferenceApi)
      .causeOfLossCodes()
      .pipe(catchError(() => of([] as CauseOfLossCodeDto[]))),
    { initialValue: [] as CauseOfLossCodeDto[] },
  );
  private readonly causeQuery = toSignal(
    this.step1.controls.causeOfLoss.valueChanges.pipe(map((v) => (typeof v === 'string' ? v : ''))),
    { initialValue: '' },
  );
  protected readonly filteredCauses = computed(() => {
    const q = this.causeQuery().trim().toLowerCase();
    const all = this.causeCodes();
    return q
      ? all.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      : all;
  });
  protected displayCause = (c: CauseOfLossCodeDto | string | null) =>
    typeof c === 'string' ? c : c ? `${c.name} (${c.code})` : '';

  constructor() {
    // Unknown policy: clear the selection, and no initial reserve (reserves need a policy, BR-C-06).
    this.step1.controls.unknownPolicy.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((unknown) => {
        if (unknown) {
          this.step1.controls.policy.setValue(null);
          this.policySearch()?.clear();
          this.step3.controls.include.setValue(false);
          this.step3.controls.include.disable();
        } else {
          this.step3.controls.include.enable();
        }
      });

    // Server errors disappear as soon as the user edits the field.
    this.step1.valueChanges
      .pipe(
        filter(() => this.stepErrors()[0].length > 0),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.clearServerErrors(0));
  }

  // ---------------------------------------------------------------- step 1
  protected selectPolicy(policy: PolicyDto): void {
    this.step1.patchValue({ policy, unknownPolicy: false });
  }

  protected clearPolicy(): void {
    this.step1.controls.policy.setValue(null);
    this.policySearch()?.clear();
  }

  // ---------------------------------------------------------------- step 2
  protected openPartyDraft(): void {
    const firstIsClaimant = !this.hasClaimant();
    this.partyDraft.set(createPartyForm(firstIsClaimant ? 'Claimant' : 'Insured'));
    this.partyDraftSubmitted.set(false);
    this.partyDraftOpen.set(true);
  }

  protected addParty(): void {
    const form = this.partyDraft();
    this.partyDraftSubmitted.set(true);
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    this.step2.controls.parties.setValue([...this.parties(), toPartyInput(form)]);
    this.partyDraftOpen.set(false);
    this.clearServerErrors(1);
  }

  protected removeParty(index: number): void {
    this.step2.controls.parties.setValue(this.parties().filter((_, i) => i !== index));
  }

  protected openRiskDraft(): void {
    this.riskDraft.set(createRiskObjectForm());
    this.riskDraftOpen.set(true);
  }

  protected addRiskObject(): void {
    const form = this.riskDraft();
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const isPrimary = this.riskObjects().length === 0;
    this.step2.controls.riskObjects.setValue([
      ...this.riskObjects(),
      toRiskObjectInput(form, isPrimary),
    ]);
    this.riskDraftOpen.set(false);
    this.clearServerErrors(1);
  }

  protected removeRiskObject(index: number): void {
    const remaining = this.riskObjects().filter((_, i) => i !== index);
    // Keep exactly one primary object.
    if (remaining.length && !remaining.some((r) => r.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    this.step2.controls.riskObjects.setValue(remaining);
  }

  // ---------------------------------------------------------------- submit
  protected create(): void {
    if (!this.canCreate()) {
      this.step1.markAllAsTouched();
      return;
    }
    const warnings = this.warnings();
    if (warnings.length === 0) {
      this.submit();
      return;
    }
    this.dialogs
      .confirm({
        title: this.transloco.translate('fnol.confirm.title'),
        message: this.transloco.translate('fnol.confirm.message'),
        warnings,
        confirmText: this.transloco.translate('fnol.confirm.create'),
        cancelText: this.transloco.translate('fnol.confirm.review'),
      })
      .subscribe((result) => result && this.submit());
  }

  private submit(): void {
    this.submitting.set(true);
    this.stepErrors.set([[], [], []]);
    const command = toCreateCommand(this.step1, this.step2, this.step3);

    this.claimsApi
      .create(command, {
        notify: 'non-validation',
        headers: { 'Idempotency-Key': this.idempotencyKey },
      })
      .subscribe({
        next: (created) => {
          this.idempotencyKey = crypto.randomUUID();
          this.notifications.success(
            this.transloco.translate('fnol.created', { claimNumber: created.claimNumber }),
          );
          void this.router.navigate(['/claims', created.id], {
            state: { createdClaimNumber: created.claimNumber },
          });
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
          if (error.isValidation) {
            this.showServerErrors(error);
          }
        },
      });
  }

  /** Puts 422 messages inline (step 1 fields) and at the top of the step they belong to. */
  private showServerErrors(error: ApiError): void {
    const perStep: [string[], string[], string[]] = [[], [], []];
    const entries = Object.entries(error.errors);
    if (entries.length === 0) {
      perStep[2].push(error.title);
    }
    for (const [field, messages] of entries) {
      const step = stepForField(field);
      perStep[step].push(...messages);
      if (step === 0) {
        const control = STEP1_FIELD_CONTROLS[field.toLowerCase()];
        if (control) {
          this.step1.controls[control].setErrors({
            ...this.step1.controls[control].errors,
            server: messages[0],
          });
          this.step1.controls[control].markAsTouched();
        }
      }
    }
    this.stepErrors.set(perStep);
    const first = perStep.findIndex((m) => m.length > 0);
    if (first >= 0 && first !== this.stepper().selectedIndex) {
      this.stepper().selectedIndex = first;
    }
  }

  private clearServerErrors(step: 0 | 1 | 2): void {
    if (this.stepErrors()[step].length === 0) {
      return;
    }
    const next = [...this.stepErrors()] as [string[], string[], string[]];
    next[step] = [];
    this.stepErrors.set(next);
  }

  private firstStep1Error(): string | null {
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params);
    const c = this.step1.controls;
    if (this.step1.hasError('policyRequired')) return t('fnol.step1.policyRequired');
    if (c.lossDate.hasError('required')) return t('fnol.step1.lossDateRequired');
    if (c.lossDate.hasError('future') || this.step1.hasError('lossFuture'))
      return t('fnol.step1.lossDateFuture');
    if (c.lossDate.invalid) return t('fnol.step1.lossDateInvalid');
    if (c.causeOfLoss.hasError('required')) return t('fnol.step1.causeRequired');
    if (c.causeOfLoss.hasError('notAnOption')) return t('fnol.step1.causeNotOption');
    if (c.lossDescription.invalid)
      return t('fnol.step1.descriptionMin', { min: this.minDescription });
    if (c.estimatedLossAmount.invalid) return t('fnol.step1.amountMin');
    const invalid = Object.values(c).find((control) => control.invalid);
    if (invalid?.errors?.['server']) return invalid.errors['server'] as string;
    return invalid ? t('fnol.step1.fixFields') : null;
  }

  protected contacts(...values: (string | null)[]): string {
    return values.filter((v) => !!v?.trim()).join(' · ');
  }

  protected serverError(control: keyof typeof this.step1.controls): string | null {
    return (this.step1.controls[control].errors?.['server'] as string | undefined) ?? null;
  }
}

import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map, startWith } from 'rxjs';
import { ApiError } from '../../../core/api/api-error';
import {
  RESERVE_COMPONENTS,
  RESERVE_TRANSACTION_TYPES,
  ReserveComponentType,
  ReserveTransactionType,
} from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import {
  allowsNegative,
  CLAIM_RESERVE_CAP,
  thresholdInfo,
} from '../../../shared/domain/reserve-authority';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

export interface AddReserveSheetData {
  store: ClaimDetailStore;
}

/**
 * Side panel to open or change a reserve component (spec 6, 10.2): Add opens or increases, Adjust is a
 * signed delta, Reverse takes the outstanding balance back to zero. Shows the authority threshold live.
 */
@Component({
  selector: 'app-add-reserve-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    CurrencyPipe,
    MatDialogModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    LabelPipe,
  ],
  template: `
    <div class="sheet">
      <header>
        <h2>{{ 'detail.addReserve.title' | transloco }}</h2>
        <button mat-icon-button mat-dialog-close [disabled]="saving()">
          <mat-icon>close</mat-icon>
        </button>
      </header>

      <form [formGroup]="form" (ngSubmit)="submit()" class="body">
        <mat-form-field class="full-width">
          <mat-label>{{ 'fnol.step3.component' | transloco }}</mat-label>
          <mat-select formControlName="component">
            @for (c of components; track c) {
              <mat-option [value]="c">{{ c | label: 'ReserveComponent' }}</mat-option>
            }
          </mat-select>
          <mat-hint>{{
            'detail.addReserve.balance' | transloco: { amount: (balance() | currency: 'USD') }
          }}</mat-hint>
        </mat-form-field>

        <div class="label">{{ 'detail.addReserve.transactionType' | transloco }}</div>
        <mat-button-toggle-group formControlName="transactionType" class="full-width types">
          @for (t of types; track t) {
            <mat-button-toggle [value]="t" [disabled]="t !== 'Add' && balance() === 0">{{
              t | label: 'ReserveTransactionType'
            }}</mat-button-toggle>
          }
        </mat-button-toggle-group>
        <div class="muted hint">
          {{ 'detail.addReserve.typeHint.' + values().transactionType | transloco }}
        </div>

        @if (values().transactionType !== 'Reverse') {
          <mat-form-field class="full-width">
            <mat-label>{{
              (values().transactionType === 'Adjust'
                ? 'detail.addReserve.delta'
                : 'fnol.step3.amount'
              ) | transloco
            }}</mat-label>
            <span matTextPrefix>$&nbsp;</span>
            <input matInput type="number" step="0.01" formControlName="amount" />
            @if (form.controls.amount.hasError('required')) {
              <mat-error>{{ 'detail.addReserve.amountRequired' | transloco }}</mat-error>
            }
          </mat-form-field>
        }

        @if (amountError(); as key) {
          <div class="banner error">
            <mat-icon>error</mat-icon><span>{{ key | transloco }}</span>
          </div>
        }
        @if (threshold(); as t) {
          <div
            class="banner"
            [class.success]="t.tone === 'success'"
            [class.warning]="t.tone === 'warning'"
          >
            <span>{{ t.labelKey | transloco }}</span>
          </div>
        }
        @if (exceedsCap()) {
          <div class="banner warning">
            <mat-icon>warning</mat-icon
            ><span>{{ 'detail.addReserve.capWarning' | transloco }}</span>
          </div>
        }

        <mat-form-field class="full-width">
          <mat-label>{{ 'detail.addReserve.reason' | transloco }}</mat-label>
          <textarea matInput rows="3" formControlName="changeReason" required></textarea>
          @if (form.controls.changeReason.hasError('required')) {
            <mat-error>{{ 'detail.addReserve.reasonRequired' | transloco }}</mat-error>
          }
        </mat-form-field>

        @if (serverErrors().length) {
          <div class="banner error" role="alert">
            <mat-icon>error</mat-icon>
            <ul>
              @for (m of serverErrors(); track m) {
                <li>{{ m }}</li>
              }
            </ul>
          </div>
        }

        <div class="actions">
          <button mat-button type="button" mat-dialog-close [disabled]="saving()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button
            mat-flat-button
            type="submit"
            [disabled]="saving() || form.invalid || !!amountError()"
          >
            @if (saving()) {
              <mat-progress-spinner mode="indeterminate" diameter="18" class="spinner" />
            }
            {{ 'detail.addReserve.submit' | transloco }}
          </button>
        </div>
      </form>
    </div>
  `,
  styles: `
    .sheet {
      height: 100%;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 16px 8px 24px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);

      h2 {
        margin: 0;
        font: var(--mat-sys-title-large);
      }
    }
    .body {
      flex: 1;
      overflow-x: hidden;
      overflow-y: auto;
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .label {
      font: var(--mat-sys-label-large);
      color: var(--color-muted);
    }
    .types mat-button-toggle {
      flex: 1;
    }
    .hint {
      font: var(--mat-sys-body-small);
      margin-top: -6px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: auto;
      padding-top: 12px;
    }
    .spinner {
      display: inline-block;
      margin-right: 8px;
    }
  `,
})
export class AddReserveSheetComponent {
  private readonly store = inject<AddReserveSheetData>(MAT_DIALOG_DATA).store;
  private readonly ref = inject(MatDialogRef<AddReserveSheetComponent>);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly components = RESERVE_COMPONENTS;
  protected readonly types = RESERVE_TRANSACTION_TYPES;
  protected readonly saving = signal(false);
  protected readonly serverErrors = signal<string[]>([]);

  protected readonly form = new FormGroup({
    component: new FormControl<ReserveComponentType>('Indemnity', { nonNullable: true }),
    transactionType: new FormControl<ReserveTransactionType>('Add', { nonNullable: true }),
    amount: new FormControl<number | null>(null, Validators.required),
    changeReason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
  });

  protected readonly values = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { requireSync: true },
  );

  protected readonly balance = computed(
    () =>
      this.store.reserves()?.components.find((c) => c.component === this.values().component)
        ?.currentAmount ?? 0,
  );

  /** Signed amount of the transaction that will be created. */
  private readonly delta = computed(() => {
    const v = this.values();
    return v.transactionType === 'Reverse' ? -this.balance() : (v.amount ?? 0);
  });

  protected readonly threshold = computed(() => thresholdInfo(this.delta()));

  protected readonly amountError = computed<string | null>(() => {
    const v = this.values();
    if (v.transactionType === 'Reverse') {
      return this.balance() === 0 ? 'detail.addReserve.nothingToReverse' : null;
    }
    if (v.amount === null) {
      return null;
    }
    if (v.transactionType === 'Add' && !allowsNegative(v.component) && v.amount <= 0) {
      return 'fnol.step3.amountPositive';
    }
    if (v.amount === 0) {
      return 'detail.addReserve.notZero';
    }
    if (
      v.transactionType === 'Adjust' &&
      !allowsNegative(v.component) &&
      this.balance() + v.amount < 0
    ) {
      return 'detail.addReserve.belowZero';
    }
    return null;
  });

  protected readonly exceedsCap = computed(() => {
    const total = this.store.reserves()?.totalApproved ?? 0;
    return (
      !this.store.reserves()?.reserveLimitOverride &&
      this.delta() > 0 &&
      total + this.delta() > CLAIM_RESERVE_CAP
    );
  });

  constructor() {
    // Reverse needs no amount (the outstanding balance is reversed).
    this.form.controls.transactionType.valueChanges.subscribe((type) => {
      const amount = this.form.controls.amount;
      if (type === 'Reverse') {
        amount.disable();
      } else {
        amount.enable();
      }
    });
  }

  protected submit(): void {
    if (this.form.invalid || this.amountError()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.serverErrors.set([]);
    this.store
      .submitReserve({
        component: v.component,
        transactionType: v.transactionType,
        amount: v.transactionType === 'Reverse' ? null : v.amount,
        changeReason: v.changeReason.trim(),
      })
      .subscribe({
        next: (result) => {
          const status = result.transaction.approvalStatus;
          this.notifications.success(
            this.transloco.translate(
              status === 'PendingApproval'
                ? 'detail.addReserve.submittedPending'
                : 'detail.addReserve.submittedApproved',
            ),
          );
          result.warnings.forEach((w) => this.notifications.warning(w));
          this.ref.close(true);
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.serverErrors.set(error.isValidation ? error.messages : []);
        },
      });
  }
}

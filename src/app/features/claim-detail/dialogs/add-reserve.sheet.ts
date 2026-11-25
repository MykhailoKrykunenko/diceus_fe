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
  templateUrl: './add-reserve.sheet.html',
  styleUrl: './add-reserve.sheet.scss',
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

import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiError } from '../../../core/api/api-error';
import { ClaimStatusTransitionDto } from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import { enumLabel, LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

export interface StatusTransitionDialogData {
  store: ClaimDetailStore;
  transition: ClaimStatusTransitionDto;
}

interface CheckItem {
  code: string;
  textKey: string;
  ok: boolean;
  /** Not blocking: CC-04 only needs an explicit confirmation. */
  warning?: boolean;
}

/**
 * Confirms a status change. For Closed it shows the closure checklist (spec 4.3, CC-01..CC-04);
 * for Open from Draft the outstanding validation issues; asks for a reason where the rules require one.
 */
@Component({
  selector: 'app-status-transition-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    CurrencyPipe,
    MatDialogModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    LabelPipe,
  ],
  templateUrl: './status-transition.dialog.html',
  styleUrl: './status-transition.dialog.scss',
})
export class StatusTransitionDialogComponent {
  protected readonly data = inject<StatusTransitionDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<StatusTransitionDialogComponent>);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = this.data.store;
  protected readonly target = this.data.transition.toStatus;

  protected readonly saving = signal(false);
  protected readonly serverErrors = signal<string[]>([]);

  protected readonly isClosing = this.target === 'Closed';
  protected readonly needsOpenReserveConfirmation = computed(
    () => this.isClosing && this.store.openReserveTotal() > 0,
  );
  protected readonly needsReason = computed(
    () =>
      this.data.transition.requiresReason ||
      this.target === 'Reopened' ||
      this.needsOpenReserveConfirmation(),
  );
  protected readonly reasonLabelKey = computed(() =>
    this.needsOpenReserveConfirmation() && !this.data.transition.requiresReason
      ? 'detail.transition.justification'
      : 'detail.transition.reason',
  );

  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly confirmOpenReserves = new FormControl(false, { nonNullable: true });
  private readonly reasonValue = toSignal(this.reason.valueChanges, { initialValue: '' });
  private readonly confirmValue = toSignal(this.confirmOpenReserves.valueChanges, {
    initialValue: false,
  });

  /** Closure conditions as far as the client can tell; the server re-checks everything. */
  protected readonly checklist = computed<CheckItem[]>(() => {
    if (!this.isClosing) {
      return [];
    }
    const criticalOpen = this.store.openIssues().some((i) => i.severity === 'Critical');
    return [
      { code: 'CC-01', textKey: 'detail.transition.cc01', ok: !this.store.hasPendingReserves() },
      { code: 'CC-02', textKey: 'detail.transition.cc02', ok: !criticalOpen },
      {
        code: 'CC-03',
        textKey: 'detail.transition.cc03',
        ok: this.store.activeClaimantCount() > 0,
      },
      {
        code: 'CC-04',
        textKey: 'detail.transition.cc04',
        ok: this.store.openReserveTotal() <= 0,
        warning: true,
      },
    ];
  });

  protected readonly openIssues = computed(() =>
    this.target === 'Open' && this.store.claim()?.status === 'Draft' ? this.store.openIssues() : [],
  );

  protected readonly canSubmit = computed(() => {
    if (this.saving()) {
      return false;
    }
    if (this.needsReason() && !this.reasonValue().trim()) {
      return false;
    }
    if (this.needsOpenReserveConfirmation() && !this.confirmValue()) {
      return false;
    }
    return !this.checklist().some((c) => !c.ok && !c.warning);
  });

  constructor() {
    if (this.needsReason()) {
      this.reason.addValidators(Validators.required);
    }
  }

  protected submit(): void {
    this.saving.set(true);
    this.serverErrors.set([]);
    this.store
      .changeStatus({
        targetStatus: this.target,
        reason: this.reason.value.trim() || null,
        confirmOpenReserves: this.confirmOpenReserves.value,
      })
      .subscribe({
        next: () => {
          this.notifications.success(
            this.transloco.translate('detail.transition.done', {
              status: enumLabel(
                this.transloco,
                'ClaimStatus',
                this.target === 'Reopened' ? 'Open' : this.target,
              ),
            }),
          );
          this.ref.close(true);
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.serverErrors.set(error.isValidation ? error.messages : []);
        },
      });
  }
}

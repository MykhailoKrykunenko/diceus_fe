import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RESERVE_COMPONENTS, ReserveTransactionDto } from '../../../core/api/api.models';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationService } from '../../../core/notifications/notification.service';
import { canApproveAmount } from '../../../shared/domain/reserve-authority';
import { DialogsService } from '../../../shared/ui/dialogs.service';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';
import { AddReserveSheetComponent, AddReserveSheetData } from '../dialogs/add-reserve.sheet';

const done = { error: () => undefined };

/** Tab 3: reserve balances, transaction history, approval workflow and GL posting status (spec 6, 11.3). */
@Component({
  selector: 'app-reserves-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    CurrencyPipe,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    TranslocoPipe,
    LabelPipe,
  ],
  templateUrl: './reserves-tab.component.html',
  styleUrl: './reserves-tab.component.scss',
})
export class ReservesTabComponent {
  protected readonly store = inject(ClaimDetailStore);
  protected readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly dialogs = inject(DialogsService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly columns = [
    'date',
    'type',
    'component',
    'amount',
    'status',
    'submittedBy',
    'approvedBy',
    'posting',
    'actions',
  ];

  /** One card per component, including components that have no transactions yet. */
  protected readonly cards = computed(() => {
    const components = this.store.reserves()?.components ?? [];
    return RESERVE_COMPONENTS.map(
      (component) =>
        components.find((c) => c.component === component) ?? {
          id: component,
          component,
          currentAmount: 0,
          pendingAmount: 0,
          status: 'Active' as const,
        },
    );
  });

  protected readonly transactions = computed(() =>
    [...(this.store.reserves()?.transactions ?? [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
  );

  protected readonly noPolicy = computed(() => !this.store.claim()?.policyId);
  protected readonly locked = computed(() => this.store.isStatus('Closed', 'Withdrawn'));

  protected isOwn(t: ReserveTransactionDto): boolean {
    return !!t.submittedByUserId && t.submittedByUserId === this.store.currentUserId();
  }

  /** Approve/Reject are only shown to Supervisor and Manager (spec 3); self-approval and authority are explained. */
  protected approvalBlocker(t: ReserveTransactionDto): string | null {
    if (this.isOwn(t)) {
      return this.transloco.translate('detail.reserves.selfApproval');
    }
    if (!canApproveAmount(this.auth.role(), t.amount)) {
      return this.transloco.translate('detail.reserves.noAuthority', {
        role: this.transloco.translate(`enums.UserRole.${t.requiredApprovalRole ?? 'Manager'}`),
      });
    }
    return null;
  }

  protected addReserve(): void {
    this.dialog.open<AddReserveSheetComponent, AddReserveSheetData>(AddReserveSheetComponent, {
      data: { store: this.store },
      position: { right: '0', top: '0' },
      height: '100vh',
      width: '460px',
      maxHeight: '100vh',
      panelClass: 'side-sheet',
      autoFocus: 'first-tabbable',
    });
  }

  protected approve(t: ReserveTransactionDto): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.reserves.approveTitle'),
        message: this.transloco.translate('detail.reserves.approveMessage', {
          component: this.transloco.translate(`enums.ReserveComponent.${t.component}`),
          amount: this.money(t.amount),
          submitter: t.submittedByName ?? '—',
        }),
        confirmText: this.transloco.translate('detail.reserves.approve'),
      })
      .subscribe((ok) => {
        if (ok) {
          this.store.approveReserve(t.id).subscribe({
            next: () =>
              this.notifications.success(this.transloco.translate('detail.reserves.approved')),
            ...done,
          });
        }
      });
  }

  protected reject(t: ReserveTransactionDto): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.reserves.rejectTitle'),
        message: this.transloco.translate('detail.reserves.rejectMessage', {
          amount: this.money(t.amount),
        }),
        reason: { label: this.transloco.translate('detail.reserves.rejectReason'), required: true },
        confirmText: this.transloco.translate('detail.reserves.reject'),
        tone: 'danger',
      })
      .subscribe((result) => {
        if (result) {
          this.store.rejectReserve(t.id, result.reason).subscribe({
            next: () =>
              this.notifications.info(this.transloco.translate('detail.reserves.rejected')),
            ...done,
          });
        }
      });
  }

  protected retract(t: ReserveTransactionDto): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.reserves.retractTitle'),
        message: this.transloco.translate('detail.reserves.retractMessage'),
        confirmText: this.transloco.translate('detail.reserves.retract'),
        tone: 'danger',
      })
      .subscribe((ok) => {
        if (ok) {
          this.store.retractReserve(t.id).subscribe({
            next: () =>
              this.notifications.info(this.transloco.translate('detail.reserves.retracted')),
            ...done,
          });
        }
      });
  }

  protected retryPosting(t: ReserveTransactionDto): void {
    this.store.retryPosting(t.id).subscribe({
      next: () => this.notifications.info(this.transloco.translate('detail.reserves.retryQueued')),
      ...done,
    });
  }

  protected setOverride(): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.reserves.overrideTitle'),
        message: this.transloco.translate('detail.reserves.overrideMessage'),
        confirmText: this.transloco.translate('detail.reserves.override'),
      })
      .subscribe((ok) => {
        if (ok) {
          this.store.setReserveLimitOverride().subscribe({
            next: () =>
              this.notifications.success(this.transloco.translate('detail.reserves.overrideSet')),
            ...done,
          });
        }
      });
  }

  private money(amount: number): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  }
}

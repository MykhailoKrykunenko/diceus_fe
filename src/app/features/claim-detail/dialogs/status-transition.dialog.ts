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
  template: `
    @let claim = store.claim()!;
    <h2 mat-dialog-title>
      {{ 'detail.transition.title' | transloco: { status: (target | label: 'ClaimStatus') } }}
    </h2>
    <mat-dialog-content>
      <p>
        {{
          'detail.transition.message'
            | transloco
              : {
                  claimNumber: claim.claimNumber,
                  from: (claim.status | label: 'ClaimStatus'),
                  to: (target | label: 'ClaimStatus'),
                }
        }}
      </p>
      @if (data.transition.description) {
        <p class="muted">{{ data.transition.description }}</p>
      }

      @if (checklist().length) {
        <h4>{{ 'detail.transition.checklist' | transloco }}</h4>
        <ul class="checklist">
          @for (item of checklist(); track item.code) {
            <li
              [class.ok]="item.ok"
              [class.warn]="!item.ok && item.warning"
              [class.fail]="!item.ok && !item.warning"
            >
              <mat-icon>{{
                item.ok ? 'check_circle' : item.warning ? 'warning' : 'cancel'
              }}</mat-icon>
              <span
                ><strong>{{ item.code }}</strong>
                {{
                  item.textKey | transloco: { amount: (store.openReserveTotal() | currency: 'USD') }
                }}</span
              >
            </li>
          }
        </ul>
      }

      @if (openIssues().length) {
        <h4>{{ 'detail.transition.openIssues' | transloco }}</h4>
        <ul class="checklist">
          @for (issue of openIssues(); track issue.id) {
            <li
              [class.fail]="issue.severity === 'Critical'"
              [class.warn]="issue.severity === 'Warning'"
            >
              <mat-icon>{{ issue.severity === 'Critical' ? 'cancel' : 'warning' }}</mat-icon>
              <span>{{ issue.message }}</span>
            </li>
          }
        </ul>
        <p class="muted">{{ 'detail.transition.issuesHint' | transloco }}</p>
      }

      @if (needsOpenReserveConfirmation()) {
        <mat-checkbox [formControl]="confirmOpenReserves">
          {{
            'detail.transition.confirmOpenReserves'
              | transloco: { amount: (store.openReserveTotal() | currency: 'USD') }
          }}
        </mat-checkbox>
      }

      @if (needsReason()) {
        <mat-form-field class="full-width reason">
          <mat-label>{{ reasonLabelKey() | transloco }}</mat-label>
          <textarea matInput rows="3" [formControl]="reason"></textarea>
          @if (reason.hasError('required')) {
            <mat-error>{{
              'common.required' | transloco: { field: (reasonLabelKey() | transloco) }
            }}</mat-error>
          }
        </mat-form-field>
      }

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
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="saving()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button mat-flat-button (click)="submit()" [disabled]="!canSubmit()">
        @if (saving()) {
          <mat-progress-spinner mode="indeterminate" diameter="18" class="spinner" />
        }
        {{ 'detail.transition.confirm' | transloco: { status: (target | label: 'ClaimStatus') } }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    h4 {
      margin: 16px 0 6px;
      font: var(--mat-sys-title-small);
    }

    .checklist {
      list-style: none;
      padding: 0;
      margin: 0;

      li {
        display: flex;
        gap: 8px;
        align-items: flex-start;
        padding: 4px 0;
      }

      .ok mat-icon {
        color: var(--color-success);
      }

      .warn mat-icon {
        color: var(--color-warning);
      }

      .fail mat-icon {
        color: var(--color-danger);
      }
    }

    .reason {
      margin-top: 12px;
    }

    .spinner {
      display: inline-block;
      margin-right: 8px;
    }
  `,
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

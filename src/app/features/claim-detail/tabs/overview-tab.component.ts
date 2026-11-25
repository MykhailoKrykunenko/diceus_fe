import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PolicyDto, ValidationIssueDto } from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import { PolicySearchComponent } from '../../../shared/forms/policy-search.component';
import { DialogsService } from '../../../shared/ui/dialogs.service';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

/** Tab 1: loss event, severity, estimate, validation issues, risk objects and editable notes. */
@Component({
  selector: 'app-overview-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    CurrencyPipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
    LabelPipe,
    PolicySearchComponent,
  ],
  templateUrl: './overview-tab.component.html',
  styleUrl: './overview-tab.component.scss',
})
export class OverviewTabComponent {
  protected readonly store = inject(ClaimDetailStore);
  private readonly dialogs = inject(DialogsService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly notes = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(4000),
  });
  protected readonly pickedPolicy = signal<PolicyDto | null>(null);

  constructor() {
    // Keep the editor in sync with the server value unless the user is editing.
    effect(() => {
      const value = this.store.claim()?.notes ?? '';
      untracked(() => {
        if (!this.notes.dirty) {
          this.notes.setValue(value);
        }
      });
    });
  }

  protected saveNotes(): void {
    const value = this.notes.value.trim();
    this.store.updateNotes(value || null).subscribe({
      next: () => {
        this.notes.markAsPristine();
        this.notifications.success(this.transloco.translate('detail.overview.notesSaved'));
      },
      error: () => undefined,
    });
  }

  protected resetNotes(): void {
    this.notes.setValue(this.store.claim()?.notes ?? '');
    this.notes.markAsPristine();
  }

  protected linkPolicy(policy: PolicyDto): void {
    this.store.linkPolicy(policy.id).subscribe({
      next: () => {
        this.pickedPolicy.set(null);
        this.notifications.success(
          this.transloco.translate('detail.overview.policyLinked', { policy: policy.policyNumber }),
        );
      },
      error: () => undefined,
    });
  }

  protected acknowledge(issue: ValidationIssueDto): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.overview.acknowledgeTitle'),
        message: issue.message,
        reason: {
          label: this.transloco.translate('detail.overview.acknowledgeNote'),
          required: true,
        },
        confirmText: this.transloco.translate('detail.overview.acknowledge'),
      })
      .subscribe((result) => {
        if (result) {
          this.store.acknowledgeIssue(issue.id, result.reason).subscribe({
            next: () =>
              this.notifications.success(this.transloco.translate('detail.overview.acknowledged')),
            error: () => undefined,
          });
        }
      });
  }
}

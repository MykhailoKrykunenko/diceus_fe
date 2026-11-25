import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiError } from '../../../core/api/api-error';
import { ClaimPartyDto } from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import { partyName } from '../../../shared/domain/labels';
import { createPartyForm, toPartyInput } from '../../../shared/forms/party-form';
import { PartyFieldsComponent } from '../../../shared/forms/party-fields.component';
import { DialogsService } from '../../../shared/ui/dialogs.service';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

/** Tab 2: parties. The last active Claimant cannot be removed (BR-P-01). */
@Component({
  selector: 'app-parties-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
    LabelPipe,
    PartyFieldsComponent,
  ],
  templateUrl: './parties-tab.component.html',
  styleUrl: './parties-tab.component.scss',
})
export class PartiesTabComponent {
  protected readonly store = inject(ClaimDetailStore);
  private readonly dialogs = inject(DialogsService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly columns = ['role', 'name', 'email', 'phone', 'state', 'actions'];
  protected readonly partyName = partyName;

  protected readonly formOpen = signal(false);
  protected readonly form = signal(createPartyForm());
  protected readonly submitted = signal(false);
  protected readonly serverErrors = signal<string[]>([]);

  protected isLastClaimant(party: ClaimPartyDto): boolean {
    return (
      party.isActive && party.partyRole === 'Claimant' && this.store.activeClaimantCount() <= 1
    );
  }

  protected openForm(): void {
    this.form.set(createPartyForm(this.store.activeClaimantCount() ? 'Insured' : 'Claimant'));
    this.submitted.set(false);
    this.serverErrors.set([]);
    this.formOpen.set(true);
  }

  protected save(): void {
    const form = this.form();
    this.submitted.set(true);
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    this.serverErrors.set([]);
    this.store.addParty(toPartyInput(form)).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.notifications.success(this.transloco.translate('detail.parties.added'));
      },
      error: (error: ApiError) => this.serverErrors.set(error.isValidation ? error.messages : []),
    });
  }

  protected remove(party: ClaimPartyDto): void {
    this.dialogs
      .confirm({
        title: this.transloco.translate('detail.parties.removeTitle'),
        message: this.transloco.translate('detail.parties.removeMessage', {
          name: partyName(party),
        }),
        confirmText: this.transloco.translate('common.remove'),
        tone: 'danger',
      })
      .subscribe((result) => {
        if (result) {
          this.store.removeParty(party.id).subscribe({
            next: () =>
              this.notifications.success(this.transloco.translate('detail.parties.removed')),
            error: () => undefined,
          });
        }
      });
  }
}

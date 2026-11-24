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
  template: `
    <div class="tab">
      <div class="toolbar">
        <h3>{{ 'detail.parties.title' | transloco }}</h3>
        <button mat-flat-button (click)="openForm()" [disabled]="formOpen() || store.busy()">
          <mat-icon>person_add</mat-icon>{{ 'fnol.step2.addParty' | transloco }}
        </button>
      </div>

      @if (store.activeClaimantCount() === 0) {
        <div class="banner warning">
          <mat-icon>warning</mat-icon>
          <span>{{ 'fnol.step2.claimantRequired' | transloco }}</span>
        </div>
      }

      @if (formOpen()) {
        <div class="draft-row">
          <app-party-fields [form]="form()" [submitted]="submitted()" />
          @if (serverErrors().length) {
            <div class="banner error">
              <mat-icon>error</mat-icon>
              <ul>
                @for (m of serverErrors(); track m) {
                  <li>{{ m }}</li>
                }
              </ul>
            </div>
          }
          <div class="draft-actions">
            <button mat-button (click)="formOpen.set(false)">
              {{ 'common.cancel' | transloco }}
            </button>
            <button mat-flat-button (click)="save()" [disabled]="store.busy()">
              {{ 'fnol.step2.addThisParty' | transloco }}
            </button>
          </div>
        </div>
      }

      <table mat-table [dataSource]="store.claim()?.parties ?? []" class="table-wrap">
        <ng-container matColumnDef="role">
          <th mat-header-cell *matHeaderCellDef>{{ 'party.role' | transloco }}</th>
          <td mat-cell *matCellDef="let p">
            <span class="pill" [class.info]="p.partyRole === 'Claimant'">{{
              p.partyRole | label: 'PartyRole'
            }}</span>
          </td>
        </ng-container>
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>{{ 'detail.parties.name' | transloco }}</th>
          <td mat-cell *matCellDef="let p">
            <div class="name">
              <mat-icon>{{ p.partyType === 'Company' ? 'business' : 'person' }}</mat-icon>
              {{ partyName(p) }}
            </div>
          </td>
        </ng-container>
        <ng-container matColumnDef="email">
          <th mat-header-cell *matHeaderCellDef>{{ 'party.email' | transloco }}</th>
          <td mat-cell *matCellDef="let p">
            @if (p.email) {
              <a [href]="'mailto:' + p.email">{{ p.email }}</a>
            } @else {
              {{ 'common.none' | transloco }}
            }
          </td>
        </ng-container>
        <ng-container matColumnDef="phone">
          <th mat-header-cell *matHeaderCellDef>{{ 'party.phone' | transloco }}</th>
          <td mat-cell *matCellDef="let p">{{ p.phone || ('common.none' | transloco) }}</td>
        </ng-container>
        <ng-container matColumnDef="state">
          <th mat-header-cell *matHeaderCellDef>{{ 'detail.parties.state' | transloco }}</th>
          <td mat-cell *matCellDef="let p">
            <span class="pill" [class.success]="p.isActive">{{
              (p.isActive ? 'detail.parties.active' : 'detail.parties.inactive') | transloco
            }}</span>
          </td>
        </ng-container>
        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef></th>
          <td mat-cell *matCellDef="let p" class="actions">
            @if (p.isActive) {
              <span
                [matTooltip]="isLastClaimant(p) ? ('detail.parties.lastClaimant' | transloco) : ''"
              >
                <button
                  mat-icon-button
                  (click)="remove(p)"
                  [disabled]="isLastClaimant(p) || store.busy()"
                  [attr.aria-label]="'common.remove' | transloco"
                >
                  <mat-icon>delete</mat-icon>
                </button>
              </span>
            }
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns" [class.inactive]="!row.isActive"></tr>
      </table>
      @if (!store.claim()?.parties?.length) {
        <div class="empty-state">
          <mat-icon>group_off</mat-icon>
          <h3>{{ 'detail.parties.empty' | transloco }}</h3>
        </div>
      }
    </div>
  `,
  styles: `
    .tab {
      padding: 20px;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;

      h3 {
        margin: 0;
        font: var(--mat-sys-title-medium);
      }
    }
    table {
      width: 100%;
    }
    .name {
      display: flex;
      align-items: center;
      gap: 8px;
      mat-icon {
        color: var(--mat-sys-primary);
      }
    }
    tr.inactive {
      opacity: 0.55;
    }
    .actions {
      text-align: right;
    }
    .draft-row {
      border: 1px dashed var(--mat-sys-outline);
      border-radius: 10px;
      padding: 16px 16px 8px;
      margin-bottom: 16px;
    }
    .draft-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding-bottom: 8px;
    }
  `,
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

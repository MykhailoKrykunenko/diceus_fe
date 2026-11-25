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
  template: `
    @let claim = store.claim()!;
    @let loss = claim.lossEvent;
    <div class="grid">
      <section class="panel">
        <h3>{{ 'detail.overview.lossEvent' | transloco }}</h3>
        <dl>
          <dt>{{ 'detail.overview.lossDate' | transloco }}</dt>
          <dd>{{ loss.lossDate | date: 'medium' }}</dd>
          <dt>{{ 'detail.overview.reported' | transloco }}</dt>
          <dd>{{ loss.reportDate | date: 'medium' }}</dd>
          <dt>{{ 'detail.overview.cause' | transloco }}</dt>
          <dd>
            {{ loss.causeOfLossName }} <span class="muted mono">{{ loss.causeOfLossCode }}</span>
            <span class="pill">{{ loss.perilCategory | label: 'PerilCategory' }}</span>
          </dd>
          <dt>{{ 'detail.overview.location' | transloco }}</dt>
          <dd>{{ loss.lossLocation || ('common.none' | transloco) }}</dd>
          <dt>{{ 'detail.overview.severity' | transloco }}</dt>
          <dd>
            @if (claim.severity) {
              <span
                class="pill"
                [class.danger]="claim.severity === 'Critical' || claim.severity === 'Catastrophic'"
                [class.info]="claim.severity === 'Standard'"
              >
                {{ claim.severity | label: 'ClaimSeverity' }}
              </span>
            } @else {
              {{ 'common.none' | transloco }}
            }
          </dd>
          <dt>{{ 'detail.overview.estimatedAmount' | transloco }}</dt>
          <dd>
            @if (loss.estimatedLossAmount !== null) {
              {{ loss.estimatedLossAmount | currency: 'USD' }}
            } @else {
              {{ 'common.none' | transloco }}
            }
          </dd>
          <dt>{{ 'detail.overview.policeReport' | transloco }}</dt>
          <dd>{{ loss.policeReportNumber || ('common.none' | transloco) }}</dd>
        </dl>
        <h4>{{ 'detail.overview.description' | transloco }}</h4>
        <p class="description">{{ loss.lossDescription }}</p>
      </section>

      <div class="side">
        <section class="panel">
          <h3>{{ 'detail.overview.policy' | transloco }}</h3>
          @if (claim.policyNumber) {
            <dl>
              <dt>{{ 'detail.overview.policyNumber' | transloco }}</dt>
              <dd class="mono">{{ claim.policyNumber }}</dd>
              <dt>{{ 'detail.overview.client' | transloco }}</dt>
              <dd>{{ claim.clientName }}</dd>
              <dt>{{ 'detail.overview.period' | transloco }}</dt>
              <dd>
                {{ claim.policyEffectiveDate | date: 'mediumDate' }} →
                {{ claim.policyExpirationDate | date: 'mediumDate' }}
              </dd>
            </dl>
          } @else {
            <div class="banner warning">
              <mat-icon>link_off</mat-icon>
              <span>{{ 'detail.overview.noPolicy' | transloco }}</span>
            </div>
            <app-policy-search (selected)="pickedPolicy.set($event)" [disabled]="store.busy()" />
            @if (pickedPolicy(); as p) {
              <div class="link-row">
                <span
                  ><span class="mono">{{ p.policyNumber }}</span> — {{ p.clientName }}</span
                >
                <button mat-flat-button (click)="linkPolicy(p)" [disabled]="store.busy()">
                  <mat-icon>link</mat-icon>{{ 'detail.overview.linkPolicy' | transloco }}
                </button>
              </div>
            }
          }
        </section>

        <section class="panel">
          <h3>{{ 'detail.overview.validation' | transloco }}</h3>
          @for (issue of claim.validationIssues; track issue.id) {
            <div class="issue" [attr.data-status]="issue.status">
              <mat-icon
                [class.critical]="issue.severity === 'Critical'"
                [class.warning]="issue.severity === 'Warning'"
              >
                {{
                  issue.status !== 'Open'
                    ? 'task_alt'
                    : issue.severity === 'Critical'
                      ? 'error'
                      : 'warning'
                }}
              </mat-icon>
              <div class="grow">
                <div>{{ issue.message }}</div>
                <div class="muted small">
                  {{ issue.ruleCode }} · {{ issue.severity | label: 'ValidationSeverity' }} ·
                  {{ issue.status | label: 'ValidationIssueStatus' }}
                  @if (issue.resolutionNote) {
                    · “{{ issue.resolutionNote }}”
                  }
                </div>
              </div>
              @if (issue.status === 'Open' && issue.severity === 'Warning') {
                <button mat-stroked-button (click)="acknowledge(issue)" [disabled]="store.busy()">
                  {{ 'detail.overview.acknowledge' | transloco }}
                </button>
              }
            </div>
          } @empty {
            <div class="muted">{{ 'detail.overview.noIssues' | transloco }}</div>
          }
        </section>
      </div>

      <section class="panel">
        <h3>{{ 'detail.overview.riskObjects' | transloco }}</h3>
        @for (o of claim.riskObjects; track o.id) {
          <div class="risk">
            <mat-icon>inventory_2</mat-icon>
            <div>
              <div class="title-line">
                <strong>{{ o.assetDescription }}</strong>
                <span class="pill">{{ o.assetType | label: 'AssetType' }}</span>
                @if (o.isPrimary) {
                  <span class="pill info">{{ 'fnol.step2.primary' | transloco }}</span>
                }
              </div>
              @if (o.assetReference) {
                <div class="muted mono small">{{ o.assetReference }}</div>
              }
              @if (o.damageDescription) {
                <div class="small">{{ o.damageDescription }}</div>
              }
            </div>
          </div>
        } @empty {
          <div class="muted">{{ 'detail.overview.noRiskObjects' | transloco }}</div>
        }
      </section>

      <section class="panel">
        <h3>{{ 'detail.overview.notes' | transloco }}</h3>
        <mat-form-field class="full-width">
          <mat-label>{{ 'detail.overview.notesLabel' | transloco }}</mat-label>
          <textarea matInput rows="5" [formControl]="notes"></textarea>
        </mat-form-field>
        <div class="notes-actions">
          <button mat-button (click)="resetNotes()" [disabled]="!notes.dirty || store.busy()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button
            mat-flat-button
            (click)="saveNotes()"
            [disabled]="!notes.dirty || notes.invalid || store.busy()"
          >
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </section>
    </div>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
      gap: 20px;
      padding: 20px;
    }

    .side {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .panel h3 {
      margin: 0 0 12px;
      font: var(--mat-sys-title-medium);
    }

    .panel h4 {
      margin: 16px 0 4px;
      font: var(--mat-sys-title-small);
    }

    dl {
      display: grid;
      grid-template-columns: 170px 1fr;
      gap: 8px 12px;
      margin: 0;
    }

    dt {
      color: var(--color-muted);
    }

    dd {
      margin: 0;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .description {
      white-space: pre-wrap;
      margin: 0;
    }

    .issue,
    .risk {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 8px 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);

      &:last-child {
        border-bottom: none;
      }
    }

    .issue[data-status='Resolved'],
    .issue[data-status='Acknowledged'] {
      opacity: 0.65;
    }

    mat-icon.critical {
      color: var(--color-danger);
    }

    mat-icon.warning {
      color: var(--color-warning);
    }

    .small {
      font: var(--mat-sys-body-small);
    }

    .link-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 8px;
    }

    .notes-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 8px;
    }
  `,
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

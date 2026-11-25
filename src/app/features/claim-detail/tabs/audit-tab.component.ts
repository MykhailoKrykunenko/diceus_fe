import { DatePipe } from '@angular/common';
import { Clipboard } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuditEntryDto } from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

type EntityTab = 'parties' | 'reserves' | 'documents' | 'overview';

/** Tab 5: append-only audit log, newest first. Read-only by design (BR-A-01). */
@Component({
  selector: 'app-audit-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatPaginatorModule,
    MatProgressBarModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    TranslocoPipe,
    LabelPipe,
  ],
  templateUrl: './audit-tab.component.html',
  styleUrl: './audit-tab.component.scss',
})
export class AuditTabComponent {
  protected readonly store = inject(ClaimDetailStore);
  private readonly clipboard = inject(Clipboard);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  readonly openEntity = output<EntityTab>();

  /** Entries whose JSON values are shown in full. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected toggle(id: string): void {
    const next = new Set(this.expanded());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.expanded.set(next);
  }

  /** Copies the JSON values (both, as one object, when the entry has before and after). */
  protected copy(entry: AuditEntryDto): void {
    const text =
      entry.oldValue && entry.newValue
        ? `{"before": ${entry.oldValue}, "after": ${entry.newValue}}`
        : (entry.oldValue ?? entry.newValue ?? '');
    if (this.clipboard.copy(this.pretty(text))) {
      this.notifications.info(this.transloco.translate('detail.audit.copied'));
    }
  }

  /** Pretty-printed JSON; anything that is not JSON is shown as it is. */
  protected pretty(value: string): string {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }

  protected onPage(event: PageEvent): void {
    this.store.setAuditPage(event.pageIndex, event.pageSize);
  }

  protected tone(eventType: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
    if (/FAILED|REJECTED|BREACH/.test(eventType)) return 'danger';
    if (/APPROVED|SIMULATED|CLOSED|CREATED$/.test(eventType) && eventType !== 'RESERVE_CREATED')
      return 'success';
    if (/RETRACTED|VALIDATION|REMOVED|REOPENED/.test(eventType)) return 'warning';
    if (/STATUS|RESERVE|DOCUMENT|PARTY/.test(eventType)) return 'info';
    return 'neutral';
  }

  /** Audit entries link to the tab that shows the related entity. */
  protected entityTab(entry: AuditEntryDto): EntityTab | null {
    const type = (entry.relatedEntityType ?? '').toLowerCase();
    if (type.includes('party')) return 'parties';
    if (type.includes('reserve')) return 'reserves';
    if (type.includes('document')) return 'documents';
    if (type.includes('validation') || type.includes('policy')) return 'overview';
    return null;
  }

  protected shortId(id: string | null): string {
    return id ? id.slice(0, 8) : '';
  }
}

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
  template: `
    @let page = store.audit();
    <div class="tab">
      <div class="toolbar">
        <h3>{{ 'detail.audit.title' | transloco }}</h3>
        <span class="muted lock-note"
          ><mat-icon inline>lock</mat-icon> {{ 'detail.audit.readOnly' | transloco }}</span
        >
      </div>
      <div class="progress-slot">
        @if (store.auditLoading()) {
          <mat-progress-bar mode="indeterminate" />
        }
      </div>
      <ol class="timeline scroll-area">
        @for (e of page?.items ?? []; track e.id) {
          <li>
            <div class="time">{{ e.createdAt | date: 'medium' }}</div>
            <div class="dot" [attr.data-tone]="tone(e.eventType)"></div>
            <div class="body">
              <div class="head">
                <span class="pill event" [attr.data-tone]="tone(e.eventType)">{{
                  e.eventType | label: 'AuditEvent'
                }}</span>
                <span class="muted user">
                  <mat-icon inline>{{ e.createdByUserId ? 'person' : 'smart_toy' }}</mat-icon>
                  {{ e.createdByName ?? ('detail.audit.system' | transloco) }}
                </span>
              </div>
              <div class="description">{{ e.description }}</div>
              @if (e.oldValue || e.newValue) {
                @let open = expanded().has(e.id);
                <div class="values">
                  @if (!open) {
                    @if (e.oldValue) {
                      <span class="json-line mono">{{ e.oldValue }}</span>
                    }
                    @if (e.oldValue && e.newValue) {
                      <mat-icon class="arrow">arrow_forward</mat-icon>
                    }
                    @if (e.newValue) {
                      <span class="json-line mono">{{ e.newValue }}</span>
                    }
                  }
                  <button
                    mat-icon-button
                    class="small-button"
                    (click)="toggle(e.id)"
                    [matTooltip]="
                      (open ? 'detail.audit.collapse' : 'detail.audit.expand') | transloco
                    "
                  >
                    <mat-icon>{{ open ? 'unfold_less' : 'unfold_more' }}</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    class="small-button"
                    (click)="copy(e)"
                    [matTooltip]="'detail.audit.copy' | transloco"
                  >
                    <mat-icon>content_copy</mat-icon>
                  </button>
                </div>
                @if (open) {
                  <div class="json-full">
                    @if (e.oldValue) {
                      <div>
                        @if (e.newValue) {
                          <div class="json-label">{{ 'detail.audit.before' | transloco }}</div>
                        }
                        <pre class="mono">{{ pretty(e.oldValue) }}</pre>
                      </div>
                    }
                    @if (e.newValue) {
                      <div>
                        @if (e.oldValue) {
                          <div class="json-label">{{ 'detail.audit.after' | transloco }}</div>
                        }
                        <pre class="mono">{{ pretty(e.newValue) }}</pre>
                      </div>
                    }
                  </div>
                }
              }
              @if (e.relatedEntityType) {
                @let target = entityTab(e);
                @if (target) {
                  <button mat-button class="entity" (click)="openEntity.emit(target)">
                    <mat-icon>link</mat-icon>{{ e.relatedEntityType }} ·
                    {{ shortId(e.relatedEntityId) }}
                  </button>
                } @else {
                  <span class="muted entity-text"
                    >{{ e.relatedEntityType }} · {{ shortId(e.relatedEntityId) }}</span
                  >
                }
              }
            </div>
          </li>
        } @empty {
          @if (!store.auditLoading()) {
            <div class="empty-state">
              <mat-icon>history</mat-icon>
              <h3>{{ 'detail.audit.empty' | transloco }}</h3>
            </div>
          }
        }
      </ol>
      <mat-paginator
        [length]="page?.totalCount ?? 0"
        [pageIndex]="store.auditPage()"
        [pageSize]="store.auditPageSize()"
        [pageSizeOptions]="[10, 20, 50]"
        (page)="onPage($event)"
      />
    </div>
  `,
  styles: `
    /* Fills the tab body: the list scrolls, the header and the paginator stay visible. */
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .tab {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 20px 20px 0;
    }

    mat-paginator {
      flex: none;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }

    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;

      h3 {
        margin: 0;
        font: var(--mat-sys-title-medium);
      }
    }

    .lock-note {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .progress-slot {
      height: 4px;
      margin: 8px 0;
    }

    .timeline {
      list-style: none;
      margin: 0;
      padding: 0;

      li {
        display: grid;
        grid-template-columns: 180px 20px 1fr;
        gap: 12px;
        padding: 10px 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
    }

    .time {
      color: var(--color-muted);
      font: var(--mat-sys-body-small);
      padding-top: 3px;
    }

    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      margin-top: 6px;
      background: var(--mat-sys-outline);
    }

    [data-tone='success'] {
      --tone: var(--color-success);
      --tone-bg: var(--color-success-bg);
    }

    [data-tone='warning'] {
      --tone: var(--color-warning);
      --tone-bg: var(--color-warning-bg);
    }

    [data-tone='danger'] {
      --tone: var(--color-danger);
      --tone-bg: var(--color-danger-bg);
    }

    [data-tone='info'] {
      --tone: var(--color-info);
      --tone-bg: var(--color-info-bg);
    }

    .dot[data-tone] {
      background: var(--tone);
    }

    .pill.event[data-tone] {
      background: var(--tone-bg);
      color: var(--tone);
    }

    .head {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .user {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font: var(--mat-sys-body-small);
    }

    .description {
      margin-top: 4px;
    }

    .values {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
    }

    .json-line {
      max-width: 420px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 12px;
      background: var(--mat-sys-surface-container);
    }

    .arrow {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: var(--color-muted);
    }

    .small-button {
      --mat-icon-button-state-layer-size: 28px;

      width: 28px;
      height: 28px;
      padding: 2px;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .json-full {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 12px;
      margin-top: 6px;

      pre {
        margin: 0;
        padding: 8px 10px;
        border-radius: 6px;
        font-size: 12px;
        line-height: 1.5;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        background: var(--mat-sys-surface-container);
        max-height: 320px;
        overflow: auto;
      }
    }

    .json-label {
      font: var(--mat-sys-label-small);
      color: var(--color-muted);
      margin-bottom: 2px;
    }

    .entity {
      margin-top: 2px;
      margin-left: -12px;
    }

    .entity-text {
      font: var(--mat-sys-body-small);
    }
  `,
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

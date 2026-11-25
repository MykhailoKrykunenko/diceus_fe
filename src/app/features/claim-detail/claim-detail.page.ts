import { Clipboard } from '@angular/cdk/clipboard';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ClaimStatusTransitionDto } from '../../core/api/api.models';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationService } from '../../core/notifications/notification.service';
import { LabelPipe } from '../../shared/ui/label.pipe';
import { StatusChipComponent } from '../../shared/ui/status-chip.component';
import { ClaimDetailStore } from './claim-detail.store';
import {
  StatusTransitionDialogComponent,
  StatusTransitionDialogData,
} from './dialogs/status-transition.dialog';
import { AuditTabComponent } from './tabs/audit-tab.component';
import { DocumentsTabComponent } from './tabs/documents-tab.component';
import { OverviewTabComponent } from './tabs/overview-tab.component';
import { PartiesTabComponent } from './tabs/parties-tab.component';
import { ReservesTabComponent } from './tabs/reserves-tab.component';

export const DETAIL_TABS = ['overview', 'parties', 'reserves', 'documents', 'audit'] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];

/** Claim detail (spec 11.3): sticky header plus five tabs. */
@Component({
  selector: 'app-claim-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ClaimDetailStore],
  imports: [
    DatePipe,
    RouterLink,
    MatTabsModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    LabelPipe,
    StatusChipComponent,
    OverviewTabComponent,
    PartiesTabComponent,
    ReservesTabComponent,
    DocumentsTabComponent,
    AuditTabComponent,
  ],
  templateUrl: './claim-detail.page.html',
  styleUrl: './claim-detail.page.scss',
})
export class ClaimDetailPage {
  protected readonly store = inject(ClaimDetailStore);
  protected readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly clipboard = inject(Clipboard);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  /** Route parameter :id (component input binding). */
  readonly id = input.required<string>();

  /** Query parameter ?tab=parties|reserves|documents|audit, so a tab can be linked and opened directly. */
  readonly tab = input<string | undefined>();
  protected readonly tabIndex = computed(() =>
    Math.max(0, DETAIL_TABS.indexOf((this.tab() ?? 'overview') as DetailTab)),
  );
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Set when we arrive straight from FNOL (router state). */
  protected readonly createdClaimNumber = signal<string | null>(
    (inject(Router).currentNavigation()?.extras.state?.['createdClaimNumber'] as
      string | undefined) ??
      (history.state?.createdClaimNumber as string | undefined) ??
      null,
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.store.load(id));
    });

    // Role switcher: reload with the new user's permissions.
    let firstUser = true;
    effect(() => {
      this.auth.user();
      if (firstUser) {
        firstUser = false;
        return;
      }
      untracked(() => this.store.refreshAll());
    });
  }

  protected copyNumber(claimNumber: string): void {
    if (this.clipboard.copy(claimNumber)) {
      this.notifications.info(this.transloco.translate('detail.header.copied', { claimNumber }));
    }
  }

  /** Selecting a tab updates the URL (each tab is its own history entry). */
  protected openTab(tab: DetailTab): void {
    if (tab === (this.tab() ?? 'overview')) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'overview' ? null : tab },
      queryParamsHandling: 'merge',
    });
  }

  protected selectTab(index: number): void {
    this.openTab(DETAIL_TABS[index] ?? 'overview');
  }

  protected startTransition(transition: ClaimStatusTransitionDto): void {
    const claim = this.store.claim();
    if (!claim) {
      return;
    }
    this.dialog.open<StatusTransitionDialogComponent, StatusTransitionDialogData>(
      StatusTransitionDialogComponent,
      {
        data: { store: this.store, transition },
        width: '560px',
        autoFocus: 'first-tabbable',
      },
    );
  }
}

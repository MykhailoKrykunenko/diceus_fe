import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, debounceTime, of } from 'rxjs';
import { CLAIM_STATUSES, ClaimListItemDto, ClaimStatus } from '../../core/api/api.models';
import { ReferenceApi } from '../../core/api/reference-api.service';
import { LabelPipe } from '../../shared/ui/label.pipe';
import { StatusChipComponent } from '../../shared/ui/status-chip.component';
import { ClaimsFilters, ClaimsListStore, EMPTY_FILTERS, PAGE_SIZES } from './claims-list.store';

/** Claims dashboard (spec 11.1). */
@Component({
  selector: 'app-claims-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    DatePipe,
    CurrencyPipe,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    TranslocoPipe,
    LabelPipe,
    StatusChipComponent,
  ],
  templateUrl: './claims-list.page.html',
  styleUrl: './claims-list.page.scss',
})
export class ClaimsListPage {
  protected readonly store = inject(ClaimsListStore);
  private readonly router = inject(Router);

  protected readonly statuses = CLAIM_STATUSES;
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly columns = [
    'claimNumber',
    'policyNumber',
    'clientName',
    'lossDate',
    'causeOfLoss',
    'status',
    'totalReserves',
  ];

  protected readonly causeCodes = toSignal(
    inject(ReferenceApi)
      .causeOfLossCodes()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  protected readonly filterForm = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    statuses: new FormControl<ClaimStatus[]>([], { nonNullable: true }),
    lossDateFrom: new FormControl<Date | null>(null),
    lossDateTo: new FormControl<Date | null>(null),
    handler: new FormControl('', { nonNullable: true }),
    causeOfLossCode: new FormControl<string | null>(null),
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.filterForm.setValue(this.store.filters(), { emitEvent: false });
    this.store.connect(destroyRef);

    this.filterForm.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      if (this.filterForm.valid) {
        this.store.setFilters(this.filterForm.getRawValue() as ClaimsFilters);
      }
    });
  }

  protected open(row: ClaimListItemDto): void {
    void this.router.navigate(['/claims', row.id]);
  }

  protected page(event: PageEvent): void {
    this.store.setPage(event.pageIndex, event.pageSize);
  }

  protected clearFilters(): void {
    this.filterForm.setValue(EMPTY_FILTERS);
  }
}

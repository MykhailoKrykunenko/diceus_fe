import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { LabelPipe } from '../ui/label.pipe';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  finalize,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { PolicyDto } from '../../core/api/api.models';
import { ReferenceApi } from '../../core/api/reference-api.service';

/** Typeahead search over the simulated policies (by number or client name). */
@Component({
  selector: 'app-policy-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslocoPipe,
    LabelPipe,
  ],
  templateUrl: './policy-search.component.html',
  styleUrl: './policy-search.component.scss',
})
export class PolicySearchComponent {
  private readonly reference = inject(ReferenceApi);

  readonly disabled = input(false);
  readonly selected = output<PolicyDto>();

  protected readonly query = new FormControl<string | PolicyDto>('', { nonNullable: true });
  protected readonly results = signal<PolicyDto[]>([]);
  protected readonly searching = signal(false);
  protected readonly noResults = signal(false);

  constructor() {
    effect(() => (this.disabled() ? this.query.disable() : this.query.enable()));
    this.query.valueChanges
      .pipe(
        filter((v): v is string => typeof v === 'string'),
        debounceTime(250),
        distinctUntilChanged(),
        tap(() => this.noResults.set(false)),
        switchMap((q) => {
          if (q.trim().length < 2) {
            this.results.set([]);
            return of(null);
          }
          this.searching.set(true);
          return this.reference.searchPolicies(q.trim()).pipe(
            catchError(() => of([] as PolicyDto[])),
            finalize(() => this.searching.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((results) => {
        if (results) {
          this.results.set(results);
          this.noResults.set(results.length === 0);
        }
      });
  }

  protected display = (value: PolicyDto | string | null): string =>
    typeof value === 'string' ? value : value ? `${value.policyNumber} — ${value.clientName}` : '';

  protected select(event: MatAutocompleteSelectedEvent): void {
    this.selected.emit(event.option.value as PolicyDto);
  }

  /** Clears the search box (e.g. when the selection is removed). */
  clear(): void {
    this.query.setValue('');
    this.results.set([]);
  }
}

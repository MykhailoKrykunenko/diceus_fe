import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';

/** Callers pass translated texts; the button defaults come from en.json (common.*). */
export interface ConfirmDialogData {
  title: string;
  message?: string;
  /** Bullet points shown in a warning banner (e.g. validation warnings). */
  warnings?: string[];
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
  /** Ask for a text (reason, note) before confirming. */
  reason?: { label: string; required: boolean; minLength?: number; value?: string };
}

/** Result: false when cancelled; otherwise `{ reason }` (empty string when no reason was asked). */
export type ConfirmDialogResult = false | { reason: string };

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      @if (data.message) {
        <p>{{ data.message }}</p>
      }
      @if (data.warnings?.length) {
        <div class="banner warning">
          <mat-icon>warning</mat-icon>
          <ul>
            @for (w of data.warnings; track w) {
              <li>{{ w }}</li>
            }
          </ul>
        </div>
      }
      @if (data.reason) {
        <mat-form-field class="full-width" subscriptSizing="dynamic">
          <mat-label>{{ data.reason.label }}</mat-label>
          <textarea matInput rows="3" [formControl]="reason" cdkFocusInitial></textarea>
          @if (reason.hasError('required')) {
            <mat-error>{{ 'common.required' | transloco: { field: data.reason.label } }}</mat-error>
          }
          @if (reason.hasError('minlength')) {
            <mat-error>{{
              'common.minLength' | transloco: { min: data.reason.minLength }
            }}</mat-error>
          }
        </mat-form-field>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false">
        {{ data.cancelText ?? ('common.cancel' | transloco) }}
      </button>
      <button
        mat-flat-button
        [class.danger]="data.tone === 'danger'"
        [disabled]="data.reason && reason.invalid"
        (click)="confirm()"
      >
        {{ data.confirmText ?? ('common.confirm' | transloco) }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      min-width: 420px;
    }

    .danger {
      --mat-button-filled-container-color: var(--color-danger);
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<ConfirmDialogComponent, ConfirmDialogResult>>(MatDialogRef);

  protected readonly reason = new FormControl(this.data.reason?.value ?? '', {
    nonNullable: true,
    validators: [
      ...(this.data.reason?.required ? [Validators.required] : []),
      ...(this.data.reason?.minLength ? [Validators.minLength(this.data.reason.minLength)] : []),
    ],
  });

  protected confirm(): void {
    if (this.data.reason && this.reason.invalid) {
      this.reason.markAsTouched();
      return;
    }
    this.ref.close({ reason: this.reason.value.trim() });
  }
}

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
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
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

import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoService } from '@jsverse/transloco';

export type NotificationLevel = 'success' | 'info' | 'warning' | 'error';

/** Snackbar messages with a visual level (spec 11.4). */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  success(message: string): void {
    this.show(message, 'success', 4000);
  }

  info(message: string): void {
    this.show(message, 'info', 4000);
  }

  warning(message: string): void {
    this.show(message, 'warning', 7000);
  }

  error(message: string): void {
    this.show(message, 'error', 8000);
  }

  show(message: string, level: NotificationLevel, duration: number): void {
    this.snackBar.open(message, this.transloco.translate('common.dismiss'), {
      duration,
      panelClass: `snack-${level}`,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
    });
  }
}

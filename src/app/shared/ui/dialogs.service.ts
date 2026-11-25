import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { map, Observable } from 'rxjs';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
  ConfirmDialogResult,
} from './confirm-dialog/confirm-dialog.component';

@Injectable({ providedIn: 'root' })
export class DialogsService {
  private readonly dialog = inject(MatDialog);

  /** Emits the result once: false when cancelled, `{ reason }` when confirmed. */
  confirm(data: ConfirmDialogData): Observable<ConfirmDialogResult> {
    return this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, ConfirmDialogResult>(
        ConfirmDialogComponent,
        {
          data,
          autoFocus: data.reason ? 'first-tabbable' : 'dialog',
        },
      )
      .afterClosed()
      .pipe(map((result) => result ?? false));
  }
}

import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiError } from '../../../core/api/api-error';
import { ClaimDocumentDto, DOCUMENT_TYPES, DocumentType } from '../../../core/api/api.models';
import { NotificationService } from '../../../core/notifications/notification.service';
import { formatFileSize } from '../../../shared/domain/labels';
import { LabelPipe } from '../../../shared/ui/label.pipe';
import { ClaimDetailStore } from '../claim-detail.store';

/** Same rules as the backend (spec 13): PDF, JPEG, PNG, DOCX, XLSX, TXT, CSV up to 50 MB. */
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.xlsx', '.txt', '.csv'];
const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Tab 4: supporting documents. Downloads open a fresh, short-lived link in a new tab. */
@Component({
  selector: 'app-documents-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
    TranslocoPipe,
    LabelPipe,
  ],
  templateUrl: './documents-tab.component.html',
  styleUrl: './documents-tab.component.scss',
})
export class DocumentsTabComponent {
  protected readonly store = inject(ClaimDetailStore);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly columns = ['name', 'type', 'uploadedAt', 'uploadedBy', 'size', 'actions'];
  protected readonly types = DOCUMENT_TYPES;
  protected readonly accept = ALLOWED_EXTENSIONS.join(',');
  protected readonly size = formatFileSize;

  protected readonly file = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly downloading = signal<string | null>(null);

  protected readonly documentType = new FormControl<DocumentType>('Other', { nonNullable: true });
  protected readonly notes = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(500),
  });

  protected pick(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.fileError.set(null);
    this.file.set(null);
    if (!file) {
      return;
    }
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      this.fileError.set('detail.documents.badType');
    } else if (file.size > MAX_FILE_BYTES) {
      this.fileError.set('detail.documents.tooLarge');
    } else if (file.size === 0) {
      this.fileError.set('detail.documents.empty_file');
    } else {
      this.file.set(file);
      if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') {
        this.documentType.setValue('Photo');
      }
    }
  }

  protected upload(): void {
    const file = this.file();
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.store
      .upload({
        file,
        documentType: this.documentType.value,
        notes: this.notes.value.trim() || null,
      })
      .subscribe({
        next: (doc) => {
          this.uploading.set(false);
          this.file.set(null);
          this.notes.reset('');
          this.fileInput().nativeElement.value = '';
          this.notifications.success(
            this.transloco.translate('detail.documents.uploaded', { name: doc.documentName }),
          );
        },
        error: (error: ApiError) => {
          this.uploading.set(false);
          if (error.isValidation) {
            this.fileError.set(null);
          }
        },
      });
  }

  /**
   * Gets a fresh short-lived link (SAS, TTL 1 h) and saves the file without leaving the page or opening a tab.
   * The bytes come straight from storage via that link, never through the API.
   */
  protected download(doc: ClaimDocumentDto): void {
    this.downloading.set(doc.id);
    this.store.downloadUrl(doc.id).subscribe({
      next: (url) => {
        if (!url) {
          this.downloading.set(null);
          this.notifications.error(this.transloco.translate('detail.documents.noLink'));
          return;
        }
        this.notifications.info(
          this.transloco.translate('detail.documents.downloadStarted', { name: doc.documentName }),
        );
        void saveFromUrl(url, doc.documentName).finally(() => this.downloading.set(null));
      },
      error: () => this.downloading.set(null),
    });
  }

  protected icon(doc: ClaimDocumentDto): string {
    if (doc.contentType.startsWith('image/')) return 'image';
    if (doc.contentType === 'application/pdf') return 'picture_as_pdf';
    if (doc.contentType.includes('sheet') || doc.contentType === 'text/csv') return 'table_chart';
    return 'description';
  }
}

/**
 * Saves a file from a (cross-origin) link. Fetching it as a blob lets the `download` attribute work and keeps
 * images/PDFs from replacing the page; if storage does not allow CORS, a plain link click is the fallback
 * (the local provider and SAS links with an attachment disposition then still download in place).
 */
async function saveFromUrl(url: string, fileName: string): Promise<void> {
  const link = document.createElement('a');
  link.download = fileName;
  link.rel = 'noopener';
  let objectUrl: string | null = null;
  try {
    const response = await fetch(url, { credentials: 'omit' });
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    objectUrl = URL.createObjectURL(await response.blob());
    link.href = objectUrl;
  } catch {
    link.href = url;
  }
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl!), 10_000);
  }
}

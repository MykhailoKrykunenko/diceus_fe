import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ClaimStatus } from '../../core/api/api.models';
import { statusColorVar } from '../domain/labels';
import { enumLabel } from './label.pipe';

/** Claim status badge with the colours of spec 11.1. */
@Component({
  selector: 'app-status-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip" [class.large]="size() === 'large'" [style.--chip-color]="color()">{{
    label()
  }}</span>`,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px;
      border-radius: 999px;
      font: var(--mat-sys-label-medium);
      white-space: nowrap;
      color: var(--chip-color);
      background: color-mix(in srgb, var(--chip-color) 13%, white);
      border: 1px solid color-mix(in srgb, var(--chip-color) 35%, white);

      &::before {
        content: '';
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--chip-color);
      }

      &.large {
        padding: 4px 14px;
        font: var(--mat-sys-label-large);
      }
    }
  `,
})
export class StatusChipComponent {
  private readonly transloco = inject(TranslocoService);
  readonly status = input.required<ClaimStatus>();
  readonly size = input<'normal' | 'large'>('normal');

  protected readonly label = computed(() =>
    enumLabel(this.transloco, 'ClaimStatus', this.status()),
  );
  protected readonly color = computed(() => statusColorVar(this.status()));
}

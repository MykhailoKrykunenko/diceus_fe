import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { humanize } from '../domain/labels';

/**
 * Display label of a backend enum value or code, from the i18n file: `enums.{group}.{value}`.
 * `{{ claim.status | label: 'ClaimStatus' }}` → "Under Investigation". Unknown values fall back to a
 * humanised form ("SOME_NEW_EVENT" → "Some new event"), so new backend values still read well.
 */
@Pipe({ name: 'label' })
export class LabelPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(value: string | null | undefined, group: string): string {
    return enumLabel(this.transloco, group, value);
  }
}

export function enumLabel(
  transloco: TranslocoService,
  group: string,
  value: string | null | undefined,
): string {
  if (!value) {
    return '';
  }
  const key = `enums.${group}.${value}`;
  const text = transloco.translate(key);
  return text && text !== key ? text : humanize(value);
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PARTY_ROLES } from '../../core/api/api.models';
import { TranslocoPipe } from '@jsverse/transloco';
import { LabelPipe } from '../ui/label.pipe';
import { PartyForm } from './party-form';

/** The fields of one party (role, Person/Company, names, contacts). Used by FNOL and the Parties tab. */
@Component({
  selector: 'app-party-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonToggleModule,
    LabelPipe,
    TranslocoPipe,
  ],
  templateUrl: './party-fields.component.html',
  styleUrl: './party-fields.component.scss',
})
export class PartyFieldsComponent {
  readonly form = input.required<PartyForm>();
  /** Show the "name required" message (set by the parent once the user tried to add the party). */
  readonly submitted = input(false);

  protected readonly roles = PARTY_ROLES;

  protected showNameError(): boolean {
    const f = this.form();
    return (
      this.submitted() && (f.hasError('personNameRequired') || f.hasError('companyNameRequired'))
    );
  }
}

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
  template: `
    @let f = form();
    <div class="fields" [formGroup]="f">
      <mat-form-field class="role">
        <mat-label>{{ 'party.role' | transloco }}</mat-label>
        <mat-select formControlName="partyRole">
          @for (role of roles; track role) {
            <mat-option [value]="role">{{ role | label: 'PartyRole' }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-button-toggle-group
        formControlName="partyType"
        [attr.aria-label]="'party.typeAria' | transloco"
        class="type-toggle"
      >
        <mat-button-toggle value="Person">{{ 'Person' | label: 'PartyType' }}</mat-button-toggle>
        <mat-button-toggle value="Company">{{ 'Company' | label: 'PartyType' }}</mat-button-toggle>
      </mat-button-toggle-group>

      @if (f.controls.partyType.value === 'Company') {
        <mat-form-field class="wide">
          <mat-label>{{ 'party.companyName' | transloco }}</mat-label>
          <input matInput formControlName="companyName" required />
        </mat-form-field>
      } @else {
        <mat-form-field>
          <mat-label>{{ 'party.firstName' | transloco }}</mat-label>
          <input matInput formControlName="firstName" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>{{ 'party.lastName' | transloco }}</mat-label>
          <input matInput formControlName="lastName" />
        </mat-form-field>
      }

      <mat-form-field>
        <mat-label>{{ 'party.email' | transloco }}</mat-label>
        <input matInput type="email" formControlName="email" />
        @if (f.controls.email.hasError('email')) {
          <mat-error>{{ 'party.emailInvalid' | transloco }}</mat-error>
        }
      </mat-form-field>
      <mat-form-field>
        <mat-label>{{ 'party.phone' | transloco }}</mat-label>
        <input matInput type="tel" formControlName="phone" />
        @if (f.controls.phone.hasError('pattern')) {
          <mat-error>{{ 'party.phoneInvalid' | transloco }}</mat-error>
        }
      </mat-form-field>
    </div>
    @if (showNameError()) {
      <div class="name-error">
        {{
          (f.controls.partyType.value === 'Company'
            ? 'party.companyNameRequired'
            : 'party.personNameRequired'
          ) | transloco
        }}
      </div>
    }
  `,
  styles: `
    .fields {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-start;
    }

    /* One line from 1280px: name and contact fields share the remaining width. */
    mat-form-field {
      flex: 1 1 140px;
      min-width: 120px;
    }

    mat-form-field.role {
      flex: 0 0 150px;
    }

    mat-form-field.wide {
      flex: 2 1 280px;
    }

    .type-toggle {
      flex: none;
    }

    .type-toggle {
      margin-top: 4px;
      height: 40px;
      align-items: center;
    }

    .name-error {
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
      margin-top: 4px;
    }
  `,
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

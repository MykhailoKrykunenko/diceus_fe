import { Routes } from '@angular/router';

/** Each feature is a lazily loaded route set (spec 11.4: ClaimsList, ClaimDetail, FnolIntake). */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'claims' },
  {
    path: 'claims',
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadChildren: () =>
          import('./features/claims-list/claims-list.routes').then((m) => m.CLAIMS_LIST_ROUTES),
      },
      {
        path: 'new',
        loadChildren: () =>
          import('./features/fnol-intake/fnol-intake.routes').then((m) => m.FNOL_INTAKE_ROUTES),
      },
      {
        path: ':id',
        loadChildren: () =>
          import('./features/claim-detail/claim-detail.routes').then((m) => m.CLAIM_DETAIL_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: 'claims' },
];

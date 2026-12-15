import { Routes } from '@angular/router';
import {
  championshipGuard,
  limitedEnabledGuard,
  masterGuard,
} from './core/guards/rbac.guards';
import { ShellComponent } from './shell/shell.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'tabs/evento',
    pathMatch: 'full',
  },
  {
    path: 'tabs',
    component: ShellComponent,
    children: [
      {
        path: 'evento',
        loadComponent: () =>
          import('./features/evento/evento.page').then((m) => m.EventoPage),
      },
      {
        path: 'regole',
        loadComponent: () =>
          import('./features/regole/regole.page').then((m) => m.RegolePage),
      },
      {
        path: 'limited',
        canActivate: [limitedEnabledGuard],
        loadComponent: () =>
          import('./features/limited/limited.page').then((m) => m.LimitedPage),
      },
      {
        path: 'campionato',
        canActivate: [championshipGuard],
        loadComponent: () =>
          import('./features/campionato/campionato.page').then((m) => m.CampionatoPage),
      },
      {
        path: 'profilo',
        loadComponent: () =>
          import('./features/profilo/profilo.page').then((m) => m.ProfiloPage),
      },
      {
        path: '',
        redirectTo: 'evento',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'backoffice',
    canActivate: [masterGuard],
    loadComponent: () =>
      import('./features/backoffice/backoffice.page').then((m) => m.BackofficePage),
  },
  {
    path: 'plancia',
    redirectTo: 'backoffice',
    pathMatch: 'full',
  },
  {
    path: 'tv',
    loadComponent: () => import('./features/tv/tv.page').then((m) => m.TvPage),
  },
  {
    path: '**',
    redirectTo: 'tabs/evento',
  },
];

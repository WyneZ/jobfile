import type { Routes } from '@angular/router';
import { signedIn } from './core/http';

export const routes: Routes = [
  { path: 'login', title: 'Log in | Jobfile', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('./ui/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', title: 'Applications | Jobfile', loadComponent: () => import('./pages/application-list').then((m) => m.ApplicationListPage) },
      { path: 'applications/new', title: 'Add application | Jobfile', loadComponent: () => import('./pages/application-form').then((m) => m.ApplicationFormPage) },
      { path: 'applications/:id', title: 'Application | Jobfile', loadComponent: () => import('./pages/application-detail').then((m) => m.ApplicationDetailPage) },
      { path: 'applications/:id/edit', title: 'Edit application | Jobfile', loadComponent: () => import('./pages/application-form').then((m) => m.ApplicationFormPage) },
      { path: 'cvs', title: 'CVs | Jobfile', loadComponent: () => import('./pages/cv-library').then((m) => m.CvLibraryPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];

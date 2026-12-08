import { Routes } from '@angular/router';

import { HomeComponent } from './components/home/home';
import { LoginComponent } from './components/login/login';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomeComponent, title: 'MicroGuard AI | Architecture risk review' },
  { path: 'login', component: LoginComponent, title: 'Sign in | MicroGuard AI' },
  {
    path: '',
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: 'dashboard', title: 'Overview | MicroGuard AI', data: { crumbs: ['Overview'] },
        loadComponent: () => import('./components/dashboard/dashboard').then(m => m.DashboardComponent) },
      { path: 'new', title: 'New analysis | MicroGuard AI', data: { crumbs: ['New analysis'] },
        loadComponent: () => import('./components/new-analysis/new-analysis').then(m => m.NewAnalysisComponent) },
      { path: 'projects', title: 'Projects | MicroGuard AI', data: { crumbs: ['Projects & history'] },
        loadComponent: () => import('./components/projects/projects').then(m => m.ProjectsComponent) },
      { path: 'fixes', title: 'Generated fixes | MicroGuard AI', data: { crumbs: ['Generated fixes'] },
        loadComponent: () => import('./components/fixes/fixes').then(m => m.FixesComponent) },
      { path: 'analysis/:id', title: 'Analysis report | MicroGuard AI', data: { crumbs: ['Projects & history', 'Report'] },
        loadComponent: () => import('./components/analysis/analysis').then(m => m.AnalysisComponent) },
      { path: 'analysis/:id/fix/:riskId', title: 'Remediation | MicroGuard AI', data: { crumbs: ['Projects & history', 'Report', 'Remediation'] },
        loadComponent: () => import('./components/remediation/remediation').then(m => m.RemediationComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DashboardComponent } from './dashboard';

describe('Dashboard', () => {
  it('should create', async () => {
    await TestBed.configureTestingModule({ imports: [DashboardComponent], providers: [provideRouter([{ path: 'login', children: [] }])] }).compileComponents();
    const fixture = TestBed.createComponent(DashboardComponent);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
  });
});

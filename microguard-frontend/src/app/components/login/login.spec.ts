import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { LoginComponent } from './login';

describe('Login', () => {
  it('should create', async () => {
    await TestBed.configureTestingModule({ imports: [LoginComponent], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(LoginComponent);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
  });
});

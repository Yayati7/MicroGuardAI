import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AnalysisComponent } from './analysis';

describe('Analysis', () => {
  it('should create', async () => {
    await TestBed.configureTestingModule({ imports: [AnalysisComponent], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(AnalysisComponent);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
  });
});

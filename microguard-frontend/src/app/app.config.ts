import { ApplicationConfig, provideBrowserGlobalErrorListeners, importProvidersFrom, inject } from '@angular/core';
import { provideRouter, withViewTransitions, Router } from '@angular/router';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { routes } from './app.routes';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { AuthInterceptor } from './services/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withViewTransitions({
      skipInitialTransition: true,
      onViewTransitionCreated: ({ transition }) => {
        const router = inject(Router);
        const to = router.getCurrentNavigation()?.finalUrl;
        if (to && router.isActive(to, { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' })) {
          transition.skipTransition();
        }
      },
    })),
    provideClientHydration(withEventReplay()),
    importProvidersFrom(FormsModule, HttpClientModule),
    // ✅ ADD THIS BLOCK (this was missing)
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true
    }
    // ✅ AuthService NOT listed here — providedIn:'root' handles it as singleton
  ]
};
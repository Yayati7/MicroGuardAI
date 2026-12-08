import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Same check every authenticated page made before: restore the Keycloak session or go to /login. */
export function ensureSession(auth: AuthService, router: Router): Promise<boolean> {
  const decide = (ok: boolean) => {
    if (!ok) router.navigate(['/login']);
    return ok;
  };
  return auth.init().then(
    authenticated => decide(authenticated || auth.isLoggedIn()),
    () => decide(auth.isLoggedIn()),
  );
}

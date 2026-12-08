import { Component, OnDestroy, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { Brand } from '../../ui/brand';
import { Icon } from '../../ui/icon';
import { LiveBackground } from '../../ui/live-bg';

@Component({
  selector: 'app-login',
  imports: [RouterLink, Brand, Icon, LiveBackground],
  templateUrl: './login.html',
})
export class LoginComponent implements OnDestroy {
  private auth = inject(AuthService);
  redirecting = signal(false);
  slow = signal(false);
  method = signal<'google' | 'password' | 'register'>('google');
  private timer: ReturnType<typeof setTimeout> | undefined;

  login(method: 'google' | 'password' | 'register' = 'google') {
    this.method.set(method);
    this.redirecting.set(true);
    this.slow.set(false);
    // The redirect normally leaves this page; if it does not, let the user retry.
    this.timer = setTimeout(() => { this.redirecting.set(false); this.slow.set(true); }, 10000);
    this.auth.login(method);
  }

  ngOnDestroy() { clearTimeout(this.timer); }
}

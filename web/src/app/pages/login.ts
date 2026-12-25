import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import type { Session } from '../core/models';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="door">
      <section class="pitch">
        <p class="brand">Jobfile</p>
        <h1>They call about a job you applied to in March. Which CV did they read?</h1>
        <p>Jobfile keeps the job description and the exact file you sent, together, after the posting is gone.</p>
        @if (demoAvailable()) {
          <button type="button" class="button ghost" [disabled]="busy()" (click)="run(api.demo())">Look around the demo</button>
        }
      </section>

      <form class="sheet" (ngSubmit)="submit()">
        <h2>{{ creating() ? 'Create an account' : 'Log in' }}</h2>
        @if (ended() && !error()) { <p class="notice">Your session ended. Log in again.</p> }
        @if (creating()) {
          <div class="field"><label for="name">Your name</label>
            <input id="name" name="name" autocomplete="name" required maxlength="80" [(ngModel)]="name"></div>
        }
        <div class="field"><label for="email">Email</label>
          <input id="email" name="email" type="email" autocomplete="email" required [(ngModel)]="email"></div>
        <div class="field"><label for="password">Password</label>
          <input id="password" name="password" type="password" required [(ngModel)]="password"
                 [attr.autocomplete]="creating() ? 'new-password' : 'current-password'">
          @if (creating()) { <small>At least 8 characters</small> }</div>
        @if (creating() && inviteRequired()) {
          <div class="field"><label for="invite">Invite code</label>
            <input id="invite" name="invite" autocomplete="off" required [(ngModel)]="inviteCode">
            <small>From the person who runs this Jobfile</small></div>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="button" [disabled]="busy()">{{ creating() ? 'Create account' : 'Log in' }}</button>
        <button type="button" class="link" (click)="creating.set(!creating()); error.set('')">
          {{ creating() ? 'I already have an account' : 'Create an account' }}
        </button>
      </form>
    </main>
  `,
})
export class LoginPage {
  readonly ended = input<string>();
  protected readonly api = inject(Api);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly inviteRequired = signal(false);
  protected readonly demoAvailable = signal(false);
  protected name = '';
  protected email = '';
  protected password = '';
  protected inviteCode = '';

  constructor() {
    // Also wakes the sleeping server while the person is typing.
    this.api.authOptions().then((options) => {
      this.inviteRequired.set(options.inviteRequired);
      this.demoAvailable.set(options.demoAvailable);
    }).catch(() => undefined);
  }

  protected submit() {
    const { email, password, name, inviteCode } = this;
    return this.run(this.creating() ? this.api.signup({ email, password, name, inviteCode }) : this.api.login({ email, password }));
  }

  protected async run(request: Promise<Session>) {
    this.busy.set(true);
    this.error.set('');
    try {
      this.session.start(await request);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(messageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}

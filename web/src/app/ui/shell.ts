import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/">Jobfile</a>
      <nav aria-label="Main">
        <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Applications</a>
        <a routerLink="/cvs" routerLinkActive="on">CVs</a>
      </nav>
      <span class="who">{{ session.user()?.name }}</span>
      <button type="button" class="link light" (click)="logOut()">Log out</button>
    </header>
    @if (session.readOnly()) {
      <p class="demo-note">You are looking at sample data. The demo is read-only.</p>
    }
    <main><router-outlet /></main>
  `,
})
export class Shell {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  protected logOut() {
    this.session.end();
    this.router.navigateByUrl('/login');
  }
}

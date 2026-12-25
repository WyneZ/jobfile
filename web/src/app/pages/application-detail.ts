import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import { type ApplicationDetail, STATUSES, STATUS_LABEL, type Status } from '../core/models';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-application-detail',
  imports: [DatePipe, RouterLink],
  template: `
    <a class="back" routerLink="/">All applications</a>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (item(); as a) {
      <div class="page-head">
        <div>
          <h1>{{ a.company }}</h1>
          <p class="sub">{{ a.position }}@if (a.location) {<span>, {{ a.location }}</span>}</p>
        </div>
        @if (!session.readOnly()) { <a class="button ghost" [routerLink]="['/applications', a.id, 'edit']">Edit</a> }
      </div>

      <div class="steps" role="group" aria-label="Status">
        @for (status of statuses; track status) {
          <button type="button" [class]="'s-' + status" [attr.aria-pressed]="a.status === status"
                  [disabled]="busy() || session.readOnly()" (click)="setStatus(status)">{{ label[status] }}</button>
        }
      </div>

      <div class="dossier">
        <section class="sheet jd">
          <h2>Job description</h2>
          @if (a.jdText) { <div class="text">{{ a.jdText }}</div> }
          @else { <p class="muted">No description saved. Paste it in before the posting disappears.</p> }
        </section>

        <aside>
          <section class="sheet sent">
            <h2>{{ a.status === 'saved' ? 'CV to send' : 'CV you sent' }}</h2>
            @if (a.resumeId) {
              <p class="cv-name">{{ a.resumeLabel }}</p>
              <p class="muted">{{ a.resumeFileName }}</p>
              <button type="button" class="button" (click)="openCv(a.resumeId)">Open CV</button>
            } @else {
              <p class="muted">No CV attached yet.</p>
            }
          </section>

          <section class="facts">
            <dl>
              <dt>Applied</dt><dd>{{ a.appliedAt ? (a.appliedAt | date: 'd MMMM y') : 'Not sent yet' }}</dd>
              @if (a.followedUpAt) { <dt>Followed up</dt><dd>{{ a.followedUpAt | date: 'd MMMM y' }}</dd> }
              @if (a.source) { <dt>Found on</dt><dd>{{ a.source }}</dd> }
              @if (a.jobUrl) { <dt>Posting</dt><dd><a [href]="a.jobUrl" target="_blank" rel="noopener noreferrer">{{ host() }}</a></dd> }
            </dl>
            @if (a.status === 'applied' && !session.readOnly()) {
              <button type="button" class="button ghost" [disabled]="busy()" (click)="followedUp()">I followed up today</button>
            }
          </section>

          @if (a.notes) { <section class="facts"><h2>Notes</h2><div class="text">{{ a.notes }}</div></section> }

          <section class="facts">
            <h2>History</h2>
            <ol class="history">
              @for (h of a.history; track $index) {
                <li [class]="'s-' + h.to"><b>{{ label[h.to] }}</b><time [attr.datetime]="h.at">{{ h.at | date: 'd MMM y' }}</time></li>
              }
            </ol>
          </section>

          @if (!session.readOnly()) {
            @if (confirming()) {
              <div class="confirm">
                <p>Delete this application, its description and history? This cannot be undone. Your CV file stays.</p>
                <button type="button" class="button danger" [disabled]="busy()" (click)="remove()">Delete application</button>
                <button type="button" class="link" (click)="confirming.set(false)">Keep it</button>
              </div>
            } @else {
              <button type="button" class="link quiet" (click)="confirming.set(true)">Delete application</button>
            }
          }
        </aside>
      </div>
    } @else if (!error()) { <p class="empty">Loading application…</p> }
  `,
})
export class ApplicationDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);
  protected readonly statuses = STATUSES;
  protected readonly label = STATUS_LABEL;
  protected readonly item = signal<ApplicationDetail | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly confirming = signal(false);
  protected readonly host = computed(() => {
    try { return new URL(this.item()?.jobUrl ?? '').hostname.replace(/^www\./, ''); } catch { return 'Open posting'; }
  });

  constructor() {
    effect(() => { const id = this.id(); void this.run(async () => this.item.set(await this.api.application(id))); });
  }

  protected setStatus(status: Status) { return this.run(async () => this.item.set(await this.api.setStatus(this.id(), status))); }
  protected followedUp() { return this.run(async () => this.item.set(await this.api.followedUp(this.id()))); }
  protected openCv(id: string) { return this.run(() => this.api.openCv(id)); }
  protected remove() {
    return this.run(async () => {
      await this.api.deleteApplication(this.id());
      await this.router.navigateByUrl('/');
    });
  }

  private async run(work: () => Promise<unknown>) {
    this.busy.set(true);
    this.error.set('');
    try { await work(); } catch (error) { this.error.set(messageOf(error)); } finally { this.busy.set(false); }
  }
}

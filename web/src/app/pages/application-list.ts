import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import { type ApplicationSummary, type Counts, STATUSES, STATUS_LABEL, type Status, today } from '../core/models';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-application-list',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <h1>Applications</h1>
      @if (!session.readOnly() && counts()?.total !== 0) { <a class="button" routerLink="/applications/new">Add application</a> }
    </div>

    @if (counts(); as c) {
      @if (c.total > 0) {
        <div class="strip" role="group" aria-label="Filter by status">
          @for (status of statuses; track status) {
            <button type="button" [class]="'s-' + status" [style.flex-grow]="c[status]" [class.none]="!c[status]"
                    [attr.aria-pressed]="filter() === status" (click)="toggle(status)">
              <b>{{ c[status] }}</b><span>{{ label[status] }}</span>
            </button>
          }
        </div>
        <div class="tools">
          <input type="search" aria-label="Search" placeholder="Search company, position, CV or job description"
                 [ngModel]="search()" (ngModelChange)="search.set($event)">
          <button type="button" class="chip" [attr.aria-pressed]="filter() === 'followUp'" (click)="toggle('followUp')">
            Needs follow-up <b>{{ c.followUp }}</b>
          </button>
          <button type="button" class="link" (click)="exportCsv()">Download CSV</button>
        </div>
      }
    }

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (items(); as list) {
      @if (list.length) {
        <ul class="ledger" [class.stale]="loading()">
          @for (item of list; track item.id) {
            <li>
              <a [routerLink]="['/applications', item.id]">
                <span class="job"><b>{{ item.company }}</b><span>{{ item.position }}</span></span>
                <span class="cv">{{ item.resumeLabel ?? 'No CV attached' }}</span>
                <span class="when">
                  {{ item.appliedAt ? (item.appliedAt | date: 'd MMM y') : 'Not sent yet' }}
                  @if (item.needsFollowUp) { <em>Follow up, {{ waiting(item) }} days quiet</em> }
                </span>
                <span [class]="'status s-' + item.status">{{ label[item.status] }}</span>
              </a>
            </li>
          }
        </ul>
      } @else if (counts()?.total) {
        <p class="empty">Nothing matches. <button type="button" class="link" (click)="clear()">Show all applications</button></p>
      } @else {
        <div class="empty">
          <h2>No applications yet</h2>
          <p>Add the next job you apply to. Paste the full description, since postings often disappear before the interview.</p>
          @if (!session.readOnly()) { <a class="button" routerLink="/applications/new">Add application</a> }
        </div>
      }
    } @else if (!error()) {
      <p class="empty">Loading applications…</p>
    }
  `,
})
export class ApplicationListPage {
  private readonly api = inject(Api);
  protected readonly session = inject(SessionStore);
  protected readonly statuses = STATUSES;
  protected readonly label = STATUS_LABEL;

  protected readonly filter = signal<Status | 'followUp' | null>(null);
  protected readonly search = signal('');
  protected readonly items = signal<ApplicationSummary[] | null>(null);
  protected readonly counts = signal<Counts | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  private readonly query = computed(() => ({ filter: this.filter(), q: this.search().trim() }));

  constructor() {
    let first = true;
    effect((onCleanup) => {
      const { filter, q } = this.query();
      // Waits for a pause in typing; cleanup cancels a request that is out of date.
      const timer = setTimeout(() => {
        this.loading.set(true);
        const request = this.api.applications({
          status: filter && filter !== 'followUp' ? filter : undefined, followUp: filter === 'followUp', q,
        }).subscribe({
          next: ({ items, counts }) => {
            this.items.set(items);
            this.counts.set(counts);
            this.error.set('');
            this.loading.set(false);
          },
          error: (error) => { this.error.set(messageOf(error)); this.loading.set(false); },
        });
        cancel = () => request.unsubscribe();
      }, first ? 0 : 200);
      let cancel = () => clearTimeout(timer);
      first = false;
      onCleanup(() => cancel());
    });
  }

  protected toggle(value: Status | 'followUp') { this.filter.set(this.filter() === value ? null : value); }
  protected clear() { this.filter.set(null); this.search.set(''); }

  protected waiting(item: ApplicationSummary) {
    const since = item.followedUpAt ?? item.appliedAt!;
    return Math.round((Date.parse(today()) - Date.parse(since)) / 86_400_000);
  }

  protected async exportCsv() {
    try {
      const url = URL.createObjectURL(await this.api.exportCsv());
      Object.assign(document.createElement('a'), { href: url, download: `jobfile-${today()}.csv` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      this.error.set(messageOf(error));
    }
  }
}

import { DatePipe } from '@angular/common';
import { Component, type OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import { type ApplicationForm, type ApplicationSummary, type Cv, STATUSES, STATUS_LABEL, type Status, today } from '../core/models';
import { CvUpload } from '../ui/cv-upload';

@Component({
  selector: 'app-application-form',
  imports: [CvUpload, DatePipe, FormsModule, RouterLink],
  template: `
    <a class="back" [routerLink]="id() ? ['/applications', id()] : ['/']">{{ id() ? 'Back to application' : 'All applications' }}</a>
    <h1>{{ id() ? 'Edit application' : 'Add application' }}</h1>
    @if (ready()) {
      <form class="entry" (ngSubmit)="save()">
        <div class="col">
          <div class="field"><label for="company">Company</label>
            <input id="company" name="company" required maxlength="120" [(ngModel)]="form.company" (blur)="checkCompany()"></div>
          @if (same().length) {
            <div class="notice" role="status">
              <b>You have been here before.</b>
              <ul>
                @for (s of same(); track s.id) {
                  <li><a [routerLink]="['/applications', s.id]" target="_blank">{{ s.position }}</a>,
                    {{ label[s.status].toLowerCase() }}@if (s.appliedAt) {<span>, applied {{ s.appliedAt | date: 'd MMM y' }}</span>}</li>
                }
              </ul>
            </div>
          }
          <div class="field"><label for="position">Position</label>
            <input id="position" name="position" required maxlength="160" [(ngModel)]="form.position"></div>
          <div class="field grow"><label for="jd">Job description</label>
            <textarea id="jd" name="jdText" rows="18" maxlength="40000" [(ngModel)]="form.jdText"
                      placeholder="Paste the whole posting"></textarea></div>
        </div>

        <div class="col">
          <div class="field"><label for="cv">CV</label>
            <select id="cv" name="resumeId" [(ngModel)]="form.resumeId">
              <option value="">No CV yet</option>
              @for (cv of cvs(); track cv.id) { <option [value]="cv.id">{{ cv.label }}</option> }
            </select>
            @if (!uploading()) { <button type="button" class="link" (click)="uploading.set(true)">Upload a new CV</button> }
          </div>
          @if (uploading()) { <app-cv-upload (uploaded)="cvUploaded($event)" /> }

          <div class="pair">
            <div class="field"><label for="status">Status</label>
              <select id="status" name="status" [ngModel]="form.status" (ngModelChange)="statusChanged($event)">
                @for (s of statuses; track s) { <option [value]="s">{{ label[s] }}</option> }
              </select></div>
            <div class="field"><label for="applied">Applied on</label>
              <input id="applied" name="appliedAt" type="date" [(ngModel)]="form.appliedAt"></div>
          </div>
          <div class="pair">
            <div class="field"><label for="source">Found on</label>
              <input id="source" name="source" list="sources" maxlength="80" [(ngModel)]="form.source">
              <datalist id="sources">
                @for (s of ['LinkedIn', 'Indeed', 'Bayt', 'Naukrigulf', 'Company website', 'Referral']; track s) { <option [value]="s"></option> }
              </datalist></div>
            <div class="field"><label for="location">Location</label>
              <input id="location" name="location" maxlength="120" [(ngModel)]="form.location"></div>
          </div>
          <div class="field"><label for="url">Job link</label>
            <input id="url" name="jobUrl" type="url" maxlength="2000" placeholder="https://" [(ngModel)]="form.jobUrl"></div>
          <div class="field"><label for="notes">Notes</label>
            <textarea id="notes" name="notes" rows="5" maxlength="10000" [(ngModel)]="form.notes"
                      placeholder="Salary, recruiter name, what to ask"></textarea></div>

          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <button class="button" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save application' }}</button>
        </div>
      </form>
    } @else if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @else { <p class="empty">Loading…</p> }
  `,
})
export class ApplicationFormPage implements OnInit {
  readonly id = input<string>();
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly statuses = STATUSES;
  protected readonly label = STATUS_LABEL;

  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly cvs = signal<Cv[]>([]);
  protected readonly same = signal<ApplicationSummary[]>([]);
  protected readonly uploading = signal(false);
  private companyCheck?: Subscription;

  protected form: ApplicationForm = {
    company: '', position: '', jdText: '', jobUrl: '', source: '', location: '', notes: '',
    resumeId: '', status: 'applied', appliedAt: today(),
  };

  async ngOnInit() {
    try {
      const id = this.id();
      const [cvs, item] = await Promise.all([this.api.cvs(), id ? this.api.application(id) : null]);
      this.cvs.set(cvs);
      if (item) {
        this.form = {
          company: item.company, position: item.position, jdText: item.jdText, jobUrl: item.jobUrl ?? '', source: item.source ?? '',
          location: item.location ?? '', notes: item.notes, resumeId: item.resumeId ?? '', status: item.status, appliedAt: item.appliedAt ?? '',
        };
      }
      this.ready.set(true);
    } catch (error) {
      this.error.set(messageOf(error));
    }
  }

  protected checkCompany() {
    this.companyCheck?.unsubscribe();
    const company = this.form.company.trim();
    if (!company) return this.same.set([]);
    this.companyCheck = this.api.sameCompany(company).subscribe({
      next: (found) => this.same.set(found.filter((a) => a.id !== this.id())),
      error: () => this.same.set([]), // only a hint; saving still works
    });
  }

  protected statusChanged(status: Status) {
    this.form.status = status;
    if (status === 'saved') this.form.appliedAt = '';
    else this.form.appliedAt ||= today();
  }

  protected cvUploaded(cv: Cv) {
    this.cvs.update((list) => [cv, ...list]);
    this.form.resumeId = cv.id;
    this.uploading.set(false);
  }

  protected async save() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const id = this.id();
      const saved = id ? await this.api.update(id, this.form) : await this.api.create(this.form);
      await this.router.navigate(['/applications', saved.id]);
    } catch (error) {
      this.error.set(messageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}

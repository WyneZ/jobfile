import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import type { Cv } from '../core/models';
import { SessionStore } from '../core/session';
import { CvUpload } from '../ui/cv-upload';

@Component({
  selector: 'app-cv-library',
  imports: [CvUpload, DatePipe, FormsModule],
  template: `
    <div class="page-head">
      <div><h1>CVs</h1><p class="sub">Each upload is its own version. Files you have sent never change.</p></div>
      @if (!session.readOnly() && !uploading()) { <button type="button" class="button" (click)="uploading.set(true)">Upload a CV</button> }
    </div>
    @if (uploading()) { <app-cv-upload (uploaded)="added($event)" /> }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (cvs(); as list) {
      @if (list.length) {
        <ul class="cvs">
          @for (cv of list; track cv.id) {
            <li class="sheet">
              <div class="about">
                @if (renaming() === cv.id) {
                  <form class="rename" (ngSubmit)="rename(cv)">
                    <input name="label" aria-label="CV name" maxlength="80" required [(ngModel)]="newLabel">
                    <button class="button">Save name</button>
                    <button type="button" class="link" (click)="renaming.set(null)">Cancel</button>
                  </form>
                } @else { <h2>{{ cv.label }}</h2> }
                <p class="muted">{{ cv.fileName }}, {{ size(cv) }}, added {{ cv.createdAt | date: 'd MMM y' }}</p>
                <p class="acts">
                  <button type="button" class="link" (click)="open(cv)">Open</button>
                  @if (!session.readOnly()) {
                    <button type="button" class="link" (click)="newLabel = cv.label; renaming.set(cv.id)">Rename</button>
                    @if (deleting() === cv.id) {
                      <button type="button" class="link bad" (click)="remove(cv)">Delete for good</button>
                      <button type="button" class="link" (click)="deleting.set(null)">Keep it</button>
                    } @else if (!cv.sentCount) { <button type="button" class="link" (click)="deleting.set(cv.id)">Delete</button> }
                  }
                </p>
              </div>
              <div class="result">
                <p>Sent <b>{{ cv.sentCount }}</b>, reached interview <b>{{ cv.interviewCount }}</b></p>
                <div class="dots" aria-hidden="true">
                  @for (n of dots(cv); track $index) { <i [class.hit]="n"></i> }
                </div>
              </div>
            </li>
          }
        </ul>
      } @else if (!uploading()) {
        <div class="empty"><h2>No CVs yet</h2><p>Upload the CV you are sending now. When you change it, upload the new one as another version.</p></div>
      }
    } @else if (!error()) { <p class="empty">Loading CVs…</p> }
  `,
})
export class CvLibraryPage {
  private readonly api = inject(Api);
  protected readonly session = inject(SessionStore);
  protected readonly cvs = signal<Cv[] | null>(null);
  protected readonly error = signal('');
  protected readonly uploading = signal(false);
  protected readonly renaming = signal<string | null>(null);
  protected readonly deleting = signal<string | null>(null);
  protected newLabel = '';

  constructor() { void this.run(async () => this.cvs.set(await this.api.cvs())); }

  protected size(cv: Cv) { return cv.sizeBytes < 1024 * 1024 ? `${Math.ceil(cv.sizeBytes / 1024)} KB` : `${(cv.sizeBytes / 1024 / 1024).toFixed(1)} MB`; }
  /** One dot per application sent, interviews first. */
  protected dots(cv: Cv) { return Array.from({ length: Math.min(cv.sentCount, 60) }, (_, i) => i < cv.interviewCount); }

  protected added(cv: Cv) {
    this.cvs.update((list) => [cv, ...(list ?? [])]);
    this.uploading.set(false);
  }
  protected open(cv: Cv) { return this.run(() => this.api.openCv(cv.id)); }
  protected rename(cv: Cv) {
    return this.run(async () => {
      const saved = await this.api.renameCv(cv.id, this.newLabel);
      this.cvs.update((list) => list!.map((c) => (c.id === cv.id ? saved : c)));
      this.renaming.set(null);
    });
  }
  protected remove(cv: Cv) {
    return this.run(async () => {
      await this.api.deleteCv(cv.id);
      this.cvs.update((list) => list!.filter((c) => c.id !== cv.id));
    });
  }

  private async run(work: () => Promise<unknown>) {
    this.error.set('');
    try { await work(); } catch (error) { this.error.set(messageOf(error)); }
  }
}

import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { messageOf } from '../core/http';
import type { Cv } from '../core/models';

/** A div, not a form, so it can sit inside the application form. */
@Component({
  selector: 'app-cv-upload',
  imports: [FormsModule],
  template: `
    <div class="upload">
      <div class="field">
        <label for="cv-file">CV file (PDF or DOCX, up to 2 MB)</label>
        <input id="cv-file" type="file" accept=".pdf,.docx" (change)="choose($event)">
      </div>
      <div class="field">
        <label for="cv-label">Name this version</label>
        <input id="cv-label" name="cvLabel" maxlength="80" placeholder="Node.js focus, v2"
               [(ngModel)]="label" [ngModelOptions]="{ standalone: true }" (keydown.enter)="$event.preventDefault(); save()">
      </div>
      <button type="button" class="button" [disabled]="busy()" (click)="save()">{{ busy() ? 'Uploading…' : 'Upload CV' }}</button>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    </div>
  `,
})
export class CvUpload {
  readonly uploaded = output<Cv>();
  protected readonly label = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private file: File | null = null;
  private readonly api = inject(Api);

  protected choose(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.error.set('');
    if (this.file && !this.label().trim()) this.label.set(this.file.name.replace(/\.(pdf|docx)$/i, '').slice(0, 80));
  }

  protected async save() {
    if (this.busy()) return;
    if (!this.file) return this.error.set('Choose a PDF or DOCX file.');
    if (this.file.size > 2 * 1024 * 1024) return this.error.set('That file is larger than 2 MB. Export a smaller PDF and try again.');
    if (!this.label().trim()) return this.error.set('Give this version a name.');
    this.busy.set(true);
    this.error.set('');
    try {
      this.uploaded.emit(await this.api.uploadCv(this.label().trim(), this.file));
    } catch (error) {
      this.error.set(messageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}

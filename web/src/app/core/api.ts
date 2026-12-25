import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  type ApplicationDetail, type ApplicationForm, type ApplicationSummary, type Counts, type Cv,
  type Session, type Status, today,
} from './models';

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  authOptions() { return this.get<{ inviteRequired: boolean; demoAvailable: boolean }>('/auth/options'); }
  login(body: { email: string; password: string }) { return this.post<Session>('/auth/login', body); }
  signup(body: { email: string; name: string; password: string; inviteCode: string }) { return this.post<Session>('/auth/signup', body); }
  demo() { return this.post<Session>('/auth/demo', {}); }

  cvs() { return this.get<Cv[]>('/resumes'); }
  uploadCv(label: string, file: File) {
    const form = new FormData();
    form.set('label', label);
    form.set('file', file);
    return this.post<Cv>('/resumes', form);
  }
  renameCv(id: string, label: string) { return firstValueFrom(this.http.patch<Cv>(`/resumes/${id}`, { label })); }
  deleteCv(id: string) { return firstValueFrom(this.http.delete<void>(`/resumes/${id}`)); }

  async openCv(id: string) {
    // Open the tab during the click; browsers block one opened after waiting.
    const tab = window.open('', '_blank');
    try {
      const { url } = await this.get<{ url: string }>(`/resumes/${id}/link`);
      const target = url.startsWith('/') ? environment.apiUrl + url : url;
      if (tab) {
        tab.opener = null;
        tab.location.href = target;
      } else {
        window.location.href = target;
      }
    } catch (error) {
      tab?.close();
      throw error;
    }
  }

  applications(filter: { status?: Status; followUp?: boolean; q?: string }) {
    const params: Record<string, string> = { today: today() };
    if (filter.status) params['status'] = filter.status;
    if (filter.followUp) params['followUp'] = 'true';
    if (filter.q) params['q'] = filter.q;
    return this.http.get<{ items: ApplicationSummary[]; counts: Counts }>('/applications', { params });
  }
  sameCompany(company: string) { return this.http.get<ApplicationSummary[]>('/applications/same-company', { params: { company } }); }
  application(id: string) { return this.get<ApplicationDetail>(`/applications/${id}`); }
  create(form: ApplicationForm) { return this.post<ApplicationDetail>('/applications', form); }
  update(id: string, form: ApplicationForm) { return firstValueFrom(this.http.put<ApplicationDetail>(`/applications/${id}`, form)); }
  setStatus(id: string, status: Status) { return this.post<ApplicationDetail>(`/applications/${id}/status`, { status, today: today() }); }
  followedUp(id: string) { return this.post<ApplicationDetail>(`/applications/${id}/follow-up`, { today: today() }); }
  deleteApplication(id: string) { return firstValueFrom(this.http.delete<void>(`/applications/${id}`)); }
  exportCsv() { return firstValueFrom(this.http.get('/applications/export.csv', { responseType: 'blob' })); }

  private get<T>(url: string) { return firstValueFrom(this.http.get<T>(url)); }
  private post<T>(url: string, body: unknown) { return firstValueFrom(this.http.post<T>(url, body)); }
}

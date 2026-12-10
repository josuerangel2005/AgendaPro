import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import type { SiteContent } from '../clinic/site-content';
import { toApiError } from './api-error';
import { ClinicApi } from './clinic-api';

/** Site document of the clinic (S5): editable draft plus last published version. */
export interface SiteDocumentDto {
  draft: SiteContent;
  published: SiteContent;
  draftVersion: number;
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
}

/** Uploaded image of the site editor (S5). */
export interface SiteImageDto {
  url: string;
}

/** Published version of the site (S8): one saved copy per publish. */
export interface SiteVersionDto {
  id: number;
  note: string | null;
  publishedAt: string;
  publishedBy: string;
}

/**
 * Client of the site endpoints (S5). It reuses the bearer token of the staff session
 * through {@link ClinicApi.staffHeaders} so both clients share one credential.
 */
@Injectable({ providedIn: 'root' })
export class SiteApi {
  private readonly http = inject(HttpClient);
  private readonly clinicApi = inject(ClinicApi);

  site(): Promise<SiteDocumentDto> {
    return this.request(this.http.get<SiteDocumentDto>('/api/v1/clinic/site', { headers: this.auth() }));
  }

  saveDraft(content: SiteContent, draftVersion: number): Promise<SiteDocumentDto> {
    return this.request(
      this.http.put<SiteDocumentDto>('/api/v1/clinic/site/draft', { content, draftVersion }, { headers: this.auth() }),
    );
  }

  publish(note?: string): Promise<SiteDocumentDto> {
    const trimmed = note?.trim();
    const body = trimmed ? { note: trimmed } : {};
    return this.request(this.http.post<SiteDocumentDto>('/api/v1/clinic/site/publish', body, { headers: this.auth() }));
  }

  versions(): Promise<SiteVersionDto[]> {
    return this.request(this.http.get<SiteVersionDto[]>('/api/v1/clinic/site/versions', { headers: this.auth() }));
  }

  restoreVersion(id: number): Promise<SiteDocumentDto> {
    return this.request(
      this.http.post<SiteDocumentDto>(`/api/v1/clinic/site/versions/${id}/restore`, {}, { headers: this.auth() }),
    );
  }

  discard(): Promise<SiteDocumentDto> {
    return this.request(this.http.post<SiteDocumentDto>('/api/v1/clinic/site/discard', {}, { headers: this.auth() }));
  }

  uploadImage(file: File): Promise<SiteImageDto> {
    const body = new FormData();
    body.append('image', file);
    return this.request(this.http.post<SiteImageDto>('/api/v1/clinic/site/images', body, { headers: this.auth() }));
  }

  private auth(): HttpHeaders {
    return this.clinicApi.staffHeaders();
  }

  private async request<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      throw toApiError(error);
    }
  }
}

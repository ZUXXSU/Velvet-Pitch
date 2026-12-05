import { http, requestRaw, ApiError } from '../http';
import type {
  ConsentState,
  DsrType,
  ExportRequest,
  Job,
  JobRef,
  Lookups,
  Notification,
  NotificationList,
  PageQuery,
  PaymentsConfig,
  PresignRequest,
  PresignResponse,
  PrivacyNotice,
  PrivacyRequest,
  UploadPurpose,
} from '../types';

export const metaApi = {
  lookups: () => http.get<Lookups>('/meta/lookups'),
};

export const uploadsApi = {
  presign: (body: PresignRequest) => http.post<PresignResponse>('/uploads/presign', body),
  uploadFile: async (purpose: UploadPurpose, file: File, onProgress?: (fraction: number) => void): Promise<string> => {
    const p = await uploadsApi.presign({ purpose, contentType: file.type || 'application/octet-stream', sizeBytes: file.size, fileName: file.name.slice(0, 200) });
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(p.method, p.uploadUrl, true);
      for (const [k, v] of Object.entries(p.headers ?? {})) xhr.setRequestHeader(k, v);
      if (!Object.keys(p.headers ?? {}).some((k) => k.toLowerCase() === 'content-type')) {
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      }
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress?.(e.loaded / e.total);
      };
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300
          ? resolve()
          : reject(new ApiError(xhr.status, 'UPLOAD_FAILED', 'Upload failed. Please try again.'));
      xhr.onerror = () => reject(new ApiError(0, 'UPLOAD_FAILED', 'Upload failed. Check your connection.'));
      xhr.send(file);
    });
    onProgress?.(1);
    return p.key;
  },
};

export const jobsApi = {
  get: (id: string, signal?: AbortSignal) => http.get<Job>(`/jobs/${encodeURIComponent(id)}`, undefined, { signal }),
};

export const notificationsApi = {
  list: (q: PageQuery & { unread?: boolean } = {}) => http.get<NotificationList>('/notifications', { ...q }),
  markRead: (id: string) => http.patch<Notification>(`/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => http.post<{ updated: number }>('/notifications/read-all'),
};

export const exportsApi = {
  create: (body: ExportRequest) => http.post<JobRef>('/exports', body),
};

export const paymentsApi = {
  config: () => http.get<PaymentsConfig>('/payments/config'),
};

export const privacyApi = {
  notice: (locale?: 'en' | 'hi') => http.get<PrivacyNotice>('/privacy/notice', locale ? { locale } : undefined),
  consents: () => http.get<{ data: ConsentState[] }>('/privacy/consents'),
  grantConsents: (purposeKeys: string[], noticeVersion?: string) =>
    http.post<{ data: ConsentState[] }>('/privacy/consents', { purposeKeys, channel: 'web', ...(noticeVersion ? { noticeVersion } : {}) }),
  revokeConsent: (purposeKey: string) => http.del<{ data: ConsentState[] }>(`/privacy/consents/${encodeURIComponent(purposeKey)}`),
  createRequest: (body: { type: DsrType; details: string }) => http.post<PrivacyRequest>('/privacy/requests', body),
  listRequests: () => http.get<{ data: PrivacyRequest[] }>('/privacy/requests'),
};

export function downloadUrl(url: string, filename?: string): void {
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadApiFile(path: string, fallbackName: string): Promise<void> {
  const res = await requestRaw(path, { headers: { Accept: '*/*' } });
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  const name = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;
  const url = URL.createObjectURL(blob);
  downloadUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

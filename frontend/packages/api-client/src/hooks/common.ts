'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { authApi } from '../endpoints/auth';
import { downloadUrl, exportsApi, jobsApi, metaApi, notificationsApi, paymentsApi, privacyApi, uploadsApi } from '../endpoints/common';
import { ApiError } from '../http';
import { qk } from '../keys';
import type { ExportRequest, Job, PageQuery, UploadPurpose } from '../types';

export function useMeQuery(enabled = true) {
  return useQuery({ queryKey: qk.me, queryFn: ({ signal }) => authApi.me(signal), enabled, staleTime: 60_000, retry: false });
}

export function useLookups() {
  return useQuery({ queryKey: qk.lookups, queryFn: metaApi.lookups, staleTime: 60 * 60_000, gcTime: 24 * 60 * 60_000 });
}

export function usePaymentsConfig() {
  return useQuery({ queryKey: qk.paymentsConfig, queryFn: paymentsApi.config, staleTime: 5 * 60_000 });
}

export function usePrivacyNotice() {
  return useQuery({ queryKey: qk.privacyNotice, queryFn: () => privacyApi.notice(), staleTime: 60 * 60_000 });
}

export function useJob(jobId: string | null | undefined, opts: { intervalMs?: number } = {}) {
  const interval = opts.intervalMs ?? 1500;
  return useQuery<Job>({
    queryKey: qk.job(jobId ?? 'idle'),
    queryFn: ({ signal }) => jobsApi.get(jobId as string, signal),
    enabled: !!jobId,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === 'done' || s === 'failed' ? false : interval;
    },
    refetchIntervalInBackground: true,
    staleTime: 0,
  });
}

export async function waitForJob(jobId: string, opts: { intervalMs?: number; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<Job> {
  const interval = opts.intervalMs ?? 1500;
  const deadline = Date.now() + (opts.timeoutMs ?? 5 * 60_000);
  for (;;) {
    const job = await jobsApi.get(jobId, opts.signal);
    if (job.status === 'done') return job;
    if (job.status === 'failed') throw new ApiError(500, 'JOB_FAILED', job.error ?? 'The export failed. Please try again.');
    if (Date.now() > deadline) throw new ApiError(504, 'JOB_TIMEOUT', 'This is taking longer than expected. Check notifications shortly.');
    await new Promise((r) => setTimeout(r, interval));
  }
}

export function useExport() {
  return useMutation({
    mutationFn: async (body: ExportRequest) => {
      const { jobId } = await exportsApi.create(body);
      const job = await waitForJob(jobId);
      if (job.resultUrl) downloadUrl(job.resultUrl);
      return job;
    },
  });
}

export function useUpload(purpose: UploadPurpose) {
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: (file: File) => {
      setProgress(0);
      return uploadsApi.uploadFile(purpose, file, setProgress);
    },
  });
  const reset = useCallback(() => {
    setProgress(0);
    mutation.reset();
  }, [mutation]);
  return { ...mutation, progress, reset };
}

export function useNotifications(q: PageQuery & { unread?: boolean } = {}) {
  return useQuery({
    queryKey: qk.notifications.list(q),
    queryFn: () => notificationsApi.list(q),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

export function useUnreadNotificationCount() {
  const q = useQuery({
    queryKey: qk.notifications.list({ unread: true, pageSize: 1 }),
    queryFn: () => notificationsApi.list({ unread: true, pageSize: 1 }),
    refetchInterval: 60_000,
    select: (r) => r.unread ?? r.meta.total,
  });
  return q.data ?? 0;
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications.all }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications.all }),
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: authApi.changePassword });
}

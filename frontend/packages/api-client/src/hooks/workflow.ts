'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workflowApi, type BoardMoveTarget, type WorkflowSide } from '../endpoints/workflow';

export const workflowKeys = {
  all: ['workflow'] as const,
  inbox: (side: WorkflowSide) => ['workflow', side, 'inbox'] as const,
  unread: (side: WorkflowSide) => ['workflow', side, 'unread'] as const,
  thread: (side: WorkflowSide, id: string) => ['workflow', side, 'thread', id] as const,
  drafts: (side: WorkflowSide, applicationId: string) => ['workflow', side, 'drafts', applicationId] as const,
  board: (campaignId: string, q: Record<string, string | undefined>) => ['workflow', 'board', campaignId, q] as const,
};

export function useInbox(side: WorkflowSide) {
  return useQuery({ queryKey: workflowKeys.inbox(side), queryFn: () => workflowApi.conversations(side), refetchInterval: 15_000 });
}

export function useUnreadMessages(side: WorkflowSide, enabled = true) {
  const q = useQuery({ queryKey: workflowKeys.unread(side), queryFn: () => workflowApi.unread(side), refetchInterval: 30_000, enabled });
  return q.data?.count ?? 0;
}

export function useConversation(side: WorkflowSide, id: string | null | undefined) {
  return useQuery({ queryKey: workflowKeys.thread(side, id ?? ''), queryFn: () => workflowApi.conversation(side, id as string), enabled: !!id, refetchInterval: 4_000 });
}

export function useDrafts(side: WorkflowSide, applicationId: string | null | undefined) {
  return useQuery({ queryKey: workflowKeys.drafts(side, applicationId ?? ''), queryFn: () => workflowApi.drafts(side, applicationId as string), enabled: !!applicationId });
}

export function useDraftMutations(side: WorkflowSide, applicationId: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: workflowKeys.drafts(side, applicationId) });
  return {
    create: useMutation({ mutationFn: (b: { deliverableId?: string | null; caption: string; mediaKeys: string[] }) => workflowApi.createDraft(applicationId, b), onSuccess: done }),
    comment: useMutation({ mutationFn: (v: { draftId: string; body: string; timestampSec?: number | null }) => workflowApi.comment(side, v.draftId, v), onSuccess: done }),
    requestChanges: useMutation({ mutationFn: (v: { draftId: string; note: string }) => workflowApi.requestChanges(v.draftId, v.note), onSuccess: done }),
    approve: useMutation({ mutationFn: (draftId: string) => workflowApi.approve(draftId), onSuccess: done }),
  };
}

export function useBoard(campaignId: string | null | undefined, q: { q?: string; tier?: string; city?: string }) {
  return useQuery({ queryKey: workflowKeys.board(campaignId ?? '', q), queryFn: () => workflowApi.board(campaignId as string, q), enabled: !!campaignId });
}

export function useBoardMove(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { applicationIds: string[]; to: BoardMoveTarget; reason?: string }) => workflowApi.move(v),
    onSettled: () => qc.invalidateQueries({ queryKey: ['workflow', 'board', campaignId] }),
  });
}

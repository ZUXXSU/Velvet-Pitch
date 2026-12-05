import { http } from '../http';

export type WorkflowSide = 'brand' | 'creator';

export interface ConversationSummary {
  id: string;
  applicationId: string;
  applicationStatus: string;
  campaignId: string;
  campaignTitle: string;
  counterpartName: string;
  counterpartHandle: string | null;
  counterpartAvatarUrl: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unread: number;
  blocked: boolean;
  blockedByMe: boolean;
  masked: boolean;
}

export interface ConversationDetail extends ConversationSummary {
  counterpartLastReadAt: string | null;
  counterpartTyping: boolean;
  canSend: boolean;
  canSendBrief: boolean;
}

export interface ChatMessage {
  id: string;
  side: WorkflowSide;
  mine: boolean;
  kind: 'text' | 'image' | 'file' | 'brief';
  body: string;
  masked: boolean;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  createdAt: string;
}

export interface MessagesPage {
  data: ChatMessage[];
  counterpartLastReadAt: string | null;
  counterpartTyping: boolean;
}

export interface DraftComment {
  id: string;
  side: WorkflowSide;
  mine: boolean;
  body: string;
  timestampSec: number | null;
  createdAt: string;
}

export type DraftStatus = 'in_review' | 'changes_requested' | 'approved' | 'superseded';

export interface ContentDraft {
  id: string;
  deliverableId: string | null;
  version: number;
  caption: string;
  captionMasked: boolean;
  status: DraftStatus;
  createdAt: string;
  decidedAt: string | null;
  media: { url: string; type: string }[];
  comments: DraftComment[];
}

export interface DraftsBundle {
  applicationId: string;
  applicationStatus: string;
  campaignTitle: string;
  deliverables: { id: string; label: string }[];
  canUpload: boolean;
  data: ContentDraft[];
}

export type BoardColumnKey = 'applied' | 'shortlisted' | 'hired' | 'content' | 'done';

export interface BoardCardItem {
  applicationId: string;
  creatorId: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  tier: string;
  city: string | null;
  followers: number;
  status: string;
  column: BoardColumnKey;
  hiredAt: string | null;
  draftStatus: DraftStatus | null;
  draftVersion: number | null;
  conversationId: string | null;
  appliedAt: string;
}

export interface BoardData {
  campaign: { id: string; title: string; slots: number; slotsFilled: number };
  columns: Record<BoardColumnKey, BoardCardItem[]>;
}

export type BoardMoveTarget = 'shortlisted' | 'hired' | 'rejected';

const c = (side: WorkflowSide, id: string) => `/${side}/conversations/${encodeURIComponent(id)}`;

export const workflowApi = {
  conversations: (side: WorkflowSide) => http.get<{ data: ConversationSummary[] }>(`/${side}/conversations`),
  unread: (side: WorkflowSide) => http.get<{ count: number }>(`/${side}/conversations/unread`),
  conversation: (side: WorkflowSide, id: string) => http.get<ConversationDetail>(c(side, id)),
  messages: (side: WorkflowSide, id: string, q: { after?: string; before?: string; limit?: number } = {}) => http.get<MessagesPage>(`${c(side, id)}/messages`, { ...q }),
  send: (side: WorkflowSide, id: string, body: { body?: string; attachmentKey?: string; attachmentName?: string }) => http.post<ChatMessage>(`${c(side, id)}/messages`, body),
  read: (side: WorkflowSide, id: string) => http.post<{ ok: true }>(`${c(side, id)}/read`),
  typing: (side: WorkflowSide, id: string) => http.post<{ ok: true }>(`${c(side, id)}/typing`),
  block: (side: WorkflowSide, id: string, blocked: boolean) => http.post<ConversationDetail>(`${c(side, id)}/block`, { blocked }),
  report: (side: WorkflowSide, id: string, body: { reason: string; details?: string }) => http.post<unknown>(`${c(side, id)}/report`, body),
  brief: (id: string) => http.post<ChatMessage>(`${c('brand', id)}/brief`),
  drafts: (side: WorkflowSide, applicationId: string) => http.get<DraftsBundle>(`/${side}/applications/${encodeURIComponent(applicationId)}/drafts`),
  createDraft: (applicationId: string, body: { deliverableId?: string | null; caption: string; mediaKeys: string[] }) =>
    http.post<{ id: string; version: number }>(`/creator/applications/${encodeURIComponent(applicationId)}/drafts`, body),
  comment: (side: WorkflowSide, draftId: string, body: { body: string; timestampSec?: number | null }) => http.post<DraftComment>(`/${side}/drafts/${encodeURIComponent(draftId)}/comments`, body),
  requestChanges: (draftId: string, note: string) => http.post<{ status: string }>(`/brand/drafts/${encodeURIComponent(draftId)}/request-changes`, { note }),
  approve: (draftId: string) => http.post<{ status: string }>(`/brand/drafts/${encodeURIComponent(draftId)}/approve`),
  board: (campaignId: string, q: { q?: string; tier?: string; city?: string } = {}) => http.get<BoardData>(`/brand/campaigns/${encodeURIComponent(campaignId)}/board`, { ...q }),
  move: (body: { applicationIds: string[]; to: BoardMoveTarget; reason?: string }) => http.post<{ ok: string[]; failed: { id: string; code: string; message: string }[] }>('/brand/board/move', body),
};

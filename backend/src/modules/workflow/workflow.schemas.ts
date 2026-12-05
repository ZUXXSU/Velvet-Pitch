import { z } from 'zod';
import { REPORT_REASONS } from '../marketplace/trust/trust.schemas.js';

export const messagesQuerySchema = z.object({
  after: z.iso.datetime().optional(),
  before: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const sendMessageBodySchema = z
  .object({
    body: z.string().trim().max(4000).optional(),
    attachmentKey: z.string().min(1).max(500).optional(),
    attachmentName: z.string().trim().max(200).optional(),
  })
  .refine((v) => Boolean(v.body) || Boolean(v.attachmentKey), { message: 'Message is empty' });
export type SendMessageBody = z.infer<typeof sendMessageBodySchema>;

export const blockBodySchema = z.object({ blocked: z.boolean() });
export type BlockBody = z.infer<typeof blockBodySchema>;

export const threadReportBodySchema = z.object({
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(2000).optional(),
});
export type ThreadReportBody = z.infer<typeof threadReportBodySchema>;

export const createDraftBodySchema = z.object({
  deliverableId: z.uuid().nullish(),
  caption: z.string().trim().max(2200).default(''),
  mediaKeys: z.array(z.string().min(1).max(500)).min(1).max(10),
});
export type CreateDraftBody = z.infer<typeof createDraftBodySchema>;

export const draftCommentBodySchema = z.object({
  body: z.string().trim().min(1).max(2000),
  timestampSec: z.number().min(0).max(36000).nullish(),
});
export type DraftCommentBody = z.infer<typeof draftCommentBodySchema>;

export const requestChangesBodySchema = z.object({ note: z.string().trim().min(1).max(2000) });
export type RequestChangesBody = z.infer<typeof requestChangesBodySchema>;

export const BOARD_COLUMNS = ['applied', 'shortlisted', 'hired', 'content', 'done'] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

export const boardQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  tier: z.string().trim().max(20).optional(),
  city: z.string().trim().max(80).optional(),
});
export type BoardQuery = z.infer<typeof boardQuerySchema>;

export const boardMoveBodySchema = z.object({
  applicationIds: z.array(z.uuid()).min(1).max(100),
  to: z.enum(['shortlisted', 'hired', 'rejected']),
  reason: z.string().trim().max(500).optional(),
});
export type BoardMoveBody = z.infer<typeof boardMoveBodySchema>;

import { Injectable, Logger } from '@nestjs/common';
import type { CalendarEntry } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import { NotificationService } from '../core/notifications/notification.service.js';
import type { CalendarCreateInput, CalendarUpdateInput } from './creatortools.schemas.js';
import { newToken, ToolSettingsService } from './settings.service.js';

const HIRED = ['shortlisted', 'content_submitted', 'live'] as const;
const DAY = 86_400_000;

export interface CalendarItem {
  id: string;
  source: 'deliverable' | 'planned_post' | 'reminder';
  title: string;
  notes: string | null;
  platform: string | null;
  startsAt: string;
  allDay: boolean;
  done: boolean;
  remindAt: string | null;
  applicationId: string | null;
  campaignId: string | null;
  brandName: string | null;
}

const icsEscape = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsStamp = (d: Date): string => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDate = (d: Date): string => d.toISOString().slice(0, 10).replace(/-/g, '');

@Injectable()
export class CalendarService {
  private readonly log = new Logger(CalendarService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly settings: ToolSettingsService,
  ) {}

  private toItem(e: CalendarEntry): CalendarItem {
    return {
      id: e.id,
      source: e.kind === 'reminder' ? 'reminder' : 'planned_post',
      title: e.title,
      notes: e.notes ?? null,
      platform: e.platform ?? null,
      startsAt: e.startsAt.toISOString(),
      allDay: e.allDay,
      done: e.done,
      remindAt: e.remindAt?.toISOString() ?? null,
      applicationId: null,
      campaignId: null,
      brandName: null,
    };
  }

  private async deliverables(creatorId: string, from: Date, to: Date): Promise<CalendarItem[]> {
    const apps = await this.prisma.application.findMany({
      where: { creatorId, status: { in: [...HIRED, 'completed'] }, campaign: { deletedAt: null, deadline: { gte: from, lte: to } } },
      select: {
        id: true,
        status: true,
        campaign: { select: { id: true, title: true, deadline: true, brand: { select: { name: true } }, deliverables: { orderBy: { position: 'asc' }, select: { label: true, quantity: true } } } },
      },
    });
    return apps.map((a) => ({
      id: `app:${a.id}`,
      source: 'deliverable',
      title: `Due: ${a.campaign.title}`,
      notes: a.campaign.deliverables.map((d) => (d.quantity && d.quantity > 1 ? `${d.quantity} × ${d.label}` : d.label)).join(' · ') || null,
      platform: null,
      startsAt: a.campaign.deadline.toISOString(),
      allDay: true,
      done: a.status === 'live' || a.status === 'completed',
      remindAt: null,
      applicationId: a.id,
      campaignId: a.campaign.id,
      brandName: a.campaign.brand.name,
    }));
  }

  async list(creatorId: string, q: { from?: Date; to?: Date }): Promise<{ items: CalendarItem[] }> {
    const from = q.from ?? new Date(Date.now() - 31 * DAY);
    let to = q.to ?? new Date(from.getTime() + 62 * DAY);
    if (to.getTime() - from.getTime() > 120 * DAY) to = new Date(from.getTime() + 120 * DAY);
    if (to < from) throw AppError.badRequest('INVALID_RANGE', '`to` must be after `from`');
    const [entries, dels] = await Promise.all([
      this.prisma.calendarEntry.findMany({ where: { creatorId, startsAt: { gte: from, lte: to } }, orderBy: { startsAt: 'asc' } }),
      this.deliverables(creatorId, from, to),
    ]);
    const items = [...entries.map((e) => this.toItem(e)), ...dels].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { items };
  }

  async create(creatorId: string, b: CalendarCreateInput): Promise<CalendarItem> {
    const count = await this.prisma.calendarEntry.count({ where: { creatorId } });
    if (count >= 2000) throw AppError.badRequest('CALENDAR_FULL', 'Calendar entry limit reached');
    const row = await this.prisma.calendarEntry.create({
      data: {
        creatorId,
        kind: b.kind,
        title: b.title,
        notes: b.notes || null,
        platform: b.platform || null,
        startsAt: b.startsAt,
        allDay: b.allDay ?? false,
        remindAt: b.remindMinutesBefore != null ? new Date(b.startsAt.getTime() - b.remindMinutesBefore * 60_000) : null,
      },
    });
    return this.toItem(row);
  }

  async update(creatorId: string, id: string, b: CalendarUpdateInput): Promise<CalendarItem> {
    const cur = await this.prisma.calendarEntry.findFirst({ where: { id, creatorId } });
    if (!cur) throw AppError.notFound('Calendar entry');
    const startsAt = b.startsAt ?? cur.startsAt;
    const remindAt =
      b.remindMinutesBefore === null
        ? null
        : b.remindMinutesBefore !== undefined
          ? new Date(startsAt.getTime() - b.remindMinutesBefore * 60_000)
          : cur.remindAt && b.startsAt
            ? new Date(cur.remindAt.getTime() + (b.startsAt.getTime() - cur.startsAt.getTime()))
            : cur.remindAt;
    const row = await this.prisma.calendarEntry.update({
      where: { id },
      data: {
        ...(b.title !== undefined ? { title: b.title } : {}),
        ...(b.notes !== undefined ? { notes: b.notes || null } : {}),
        ...(b.kind !== undefined ? { kind: b.kind } : {}),
        ...(b.platform !== undefined ? { platform: b.platform || null } : {}),
        ...(b.allDay !== undefined ? { allDay: b.allDay } : {}),
        ...(b.done !== undefined ? { done: b.done } : {}),
        startsAt,
        remindAt,
        ...(remindAt?.getTime() !== cur.remindAt?.getTime() ? { remindedAt: null } : {}),
      },
    });
    return this.toItem(row);
  }

  async remove(creatorId: string, id: string): Promise<void> {
    const res = await this.prisma.calendarEntry.deleteMany({ where: { id, creatorId } });
    if (!res.count) throw AppError.notFound('Calendar entry');
  }

  async feed(creatorId: string) {
    const s = await this.settings.get(creatorId);
    return { token: s.icsToken, url: `${this.settings.apiBase()}/v1/creator-tools/ics/${s.icsToken}.ics` };
  }

  async rotate(creatorId: string) {
    await this.settings.get(creatorId);
    await this.prisma.creatorToolSettings.update({ where: { creatorId }, data: { icsToken: newToken() } });
    return this.feed(creatorId);
  }

  async ics(rawToken: string): Promise<string> {
    const token = rawToken.replace(/\.ics$/i, '');
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) throw AppError.notFound('Calendar');
    const s = await this.prisma.creatorToolSettings.findUnique({ where: { icsToken: token }, select: { creatorId: true } });
    if (!s) throw AppError.notFound('Calendar');
    const from = new Date(Date.now() - 60 * DAY);
    const to = new Date(Date.now() + 365 * DAY);
    const [entries, dels] = await Promise.all([
      this.prisma.calendarEntry.findMany({ where: { creatorId: s.creatorId, startsAt: { gte: from, lte: to } }, orderBy: { startsAt: 'asc' }, take: 1500 }),
      this.deliverables(s.creatorId, from, to),
    ]);
    const now = icsStamp(new Date());
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Velvet Pitch//Creator Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Velvet Pitch', 'X-PUBLISHED-TTL:PT1H'];
    for (const it of [...entries.map((e) => this.toItem(e)), ...dels]) {
      const start = new Date(it.startsAt);
      lines.push('BEGIN:VEVENT', `UID:${it.id.replace(':', '-')}@velvetpitch`, `DTSTAMP:${now}`);
      if (it.allDay) lines.push(`DTSTART;VALUE=DATE:${icsDate(start)}`, `DTEND;VALUE=DATE:${icsDate(new Date(start.getTime() + DAY))}`);
      else lines.push(`DTSTART:${icsStamp(start)}`, `DTEND:${icsStamp(new Date(start.getTime() + 30 * 60_000))}`);
      lines.push(`SUMMARY:${icsEscape(it.brandName ? `${it.title} (${it.brandName})` : it.title)}`);
      if (it.notes) lines.push(`DESCRIPTION:${icsEscape(it.notes)}`);
      if (it.done) lines.push('STATUS:CONFIRMED');
      if (it.remindAt) {
        const mins = Math.max(0, Math.round((start.getTime() - new Date(it.remindAt).getTime()) / 60_000));
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(it.title)}`, `TRIGGER:-PT${mins}M`, 'END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  async runReminders(now = new Date()): Promise<{ sent: number }> {
    let sent = 0;
    const due = await this.prisma.calendarEntry.findMany({ where: { remindAt: { lte: now }, remindedAt: null, done: false, startsAt: { gte: new Date(now.getTime() - DAY) } }, take: 500 });
    if (due.length) {
      const creators = await this.prisma.creator.findMany({ where: { id: { in: [...new Set(due.map((d) => d.creatorId))] } }, select: { id: true, userId: true } });
      const userOf = new Map(creators.map((c) => [c.id, c.userId]));
      for (const e of due) {
        const claimed = await this.prisma.calendarEntry.updateMany({ where: { id: e.id, remindedAt: null }, data: { remindedAt: now } });
        const userId = userOf.get(e.creatorId);
        if (!claimed.count || !userId) continue;
        await this.safeNotify(userId, e.kind === 'reminder' ? 'Reminder' : 'Time to post', e.title, `/creator/calendar?date=${e.startsAt.toISOString().slice(0, 10)}`);
        sent++;
      }
    }
    const apps = await this.prisma.application.findMany({
      where: { status: { in: [...HIRED] }, campaign: { deletedAt: null, deadline: { gte: new Date(now.getTime() - DAY / 2), lte: new Date(now.getTime() + 2 * DAY) } } },
      select: { id: true, creator: { select: { userId: true } }, campaign: { select: { title: true, deadline: true } } },
      take: 1000,
    });
    for (const a of apps) {
      const hours = (a.campaign.deadline.getTime() - now.getTime()) / 3_600_000;
      const bucket = hours <= 24 ? '24h' : '48h';
      const key = `deliverable:${a.id}:${bucket}`;
      const ok = await this.prisma.calendarReminderLog.createMany({ data: [{ key }], skipDuplicates: true });
      if (!ok.count) continue;
      await this.safeNotify(a.creator.userId, bucket === '24h' ? 'Deliverable due tomorrow' : 'Deliverable due in 2 days', a.campaign.title, `/creator/applications?id=${a.id}`);
      sent++;
    }
    return { sent };
  }

  private async safeNotify(userId: string, title: string, body: string, deepLink: string) {
    try {
      await this.notifications.notify(userId, { type: 'reminder', title, body, deepLink, channels: ['push'] });
    } catch (err) {
      this.log.warn(`calendar reminder notify failed: ${String(err)}`);
    }
  }
}

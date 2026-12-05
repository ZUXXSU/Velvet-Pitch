import { createHash } from 'node:crypto';
import { addDays, dateOnly, makeRng, uid, type DemoCtx } from './demo.lib.js';

const NS = 'creatortools';
const token = (k: string): string => createHash('sha256').update(`velvet-${NS}-${k}`).digest('base64url').slice(0, 24);

const LINKS = [
  { title: 'Latest YouTube video', url: 'https://youtube.com/@velvetpitch' },
  { title: 'Shop my favourites', url: 'https://example.com/shop' },
  { title: 'Book a collab on Velvet Pitch', url: 'https://velvetpitch.com' },
  { title: 'My skincare routine', url: 'https://example.com/routine' },
  { title: 'Podcast episode', url: 'https://open.spotify.com/show/velvet' },
];
const POSTS = ['Reel: Get ready with me', 'Carousel: weekly picks', 'Story Q&A', 'YouTube vlog', 'Static post: outfit of the day', 'Live session'];
const PLATFORMS = ['instagram', 'youtube', 'instagram', 'instagram', 'youtube', 'instagram'];
const THEMES = ['velvet', 'noir', 'rose_gold', 'aurora', 'pearl'];

export async function seedCreatorTools(ctx: DemoCtx): Promise<void> {
  const { db, anchor } = ctx;
  const rng = makeRng(NS);
  const creators = ctx.creators.slice(0, 24);
  let settings = 0;
  let links = 0;
  let entries = 0;
  let daily = 0;
  for (const [i, c] of creators.entries()) {
    await db.creatorToolSettings.upsert({
      where: { creatorId: c.id },
      create: { creatorId: c.id, icsToken: token(`ics-${c.handle}`), mediaKitToken: token(`mk-${c.handle}`), bioTheme: THEMES[i % THEMES.length]! },
      update: {},
    });
    settings++;
    const n = 3 + (i % 3);
    for (let j = 0; j < n; j++) {
      const id = uid(NS, `link-${c.handle}-${j}`);
      const l = LINKS[(i + j) % LINKS.length]!;
      await db.bioLink.upsert({ where: { id }, create: { id, creatorId: c.id, title: l.title, url: l.url, position: j }, update: {} });
      links++;
      let total = 0;
      for (let d = 0; d < 30; d++) {
        const clicks = Math.floor(rng.next() * (12 - j * 2));
        if (!clicks) continue;
        total += clicks;
        const day = dateOnly(addDays(anchor, -d));
        await db.bioLinkDaily.upsert({ where: { linkId_day: { linkId: id, day } }, create: { linkId: id, day, clicks }, update: { clicks } });
        daily++;
      }
      await db.bioLink.update({ where: { id }, data: { clicks: total } });
    }
    for (let k = 0; k < 8; k++) {
      const id = uid(NS, `entry-${c.handle}-${k}`);
      const startsAt = new Date(dateOnly(addDays(anchor, k * 3 - 6)).getTime() + (10 + (k % 6)) * 3_600_000 + 30 * 60_000);
      const reminder = k % 4 === 3;
      await db.calendarEntry.upsert({
        where: { id },
        create: {
          id,
          creatorId: c.id,
          kind: reminder ? 'reminder' : 'planned_post',
          title: reminder ? 'Send invoice to brand' : POSTS[(i + k) % POSTS.length]!,
          platform: reminder ? null : PLATFORMS[(i + k) % PLATFORMS.length]!,
          startsAt,
          remindAt: new Date(startsAt.getTime() - 60 * 60_000),
          remindedAt: startsAt < anchor ? startsAt : null,
          done: startsAt < anchor,
        },
        update: {},
      });
      entries++;
    }
  }
  ctx.log('creatortools_settings', settings);
  ctx.log('creatortools_bio_links', links);
  ctx.log('creatortools_bio_daily', daily);
  ctx.log('creatortools_calendar', entries);
}

import { describe, expect, it } from 'vitest';
import { scanContact } from '@velvet/shared';

describe('contact detector', () => {
  it.each([
    ['Call me on 98765 43210', 'phone'],
    ['my no is +91-98765-43210', 'phone'],
    ['nine eight seven six five four three two one zero', 'phone'],
    ['nau aath saat chhe paanch chaar teen do ek shunya', 'phone'],
    ['reach me at priya dot k at gmail dot com', 'email'],
    ['priya(at)gmail(dot)com', 'email'],
    ['ping on wa.me/919876543210', 'phone'],
    ['dm on t.me/priyak', 'messaging_link'],
    ['pay to priya@okaxis', 'upi'],
    ['follow @priya.creates', 'handle'],
    ['links in linktr.ee/priya', 'messaging_link'],
  ])('detects %s', (text, type) => {
    const r = scanContact(text);
    expect(r.hasContact).toBe(true);
    expect(r.findings.some((f) => f.type === type)).toBe(true);
    expect(r.masked).toContain('[contact removed]');
  });

  it('does not flag clean briefs', () => {
    const r = scanContact('Show the product in natural light, 30-45s reel, no before/after claims. Budget is 25000 for 3 posts.');
    expect(r.hasContact).toBe(false);
    expect(r.action).toBe('allow');
  });

  it('allows the brand own handle', () => {
    expect(scanContact('Tag @nomadthreads in the caption', { allowHandles: ['nomadthreads'] }).hasContact).toBe(false);
  });

  it('masks in the original text', () => {
    const r = scanContact('Hi, WhatsApp 98765\u200b43210 please');
    expect(r.masked).not.toMatch(/98765/);
  });
});

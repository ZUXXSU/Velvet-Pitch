import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Browser } from 'playwright-core';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { renderTemplate } from '../domain/template-engine.js';

const STATIC_ALLOWED_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const MEDIA_HOST_SUFFIXES = ['.cdninstagram.com', '.fbcdn.net', '.ytimg.com', '.googleusercontent.com'];

@Injectable()
export class PdfRendererService implements OnModuleDestroy {
  private readonly log = new Logger(PdfRendererService.name);
  private browser: Promise<Browser> | null = null;
  private readonly templateCache = new Map<string, string>();
  private readonly templatesDir: string;
  private readonly allowedHosts: Set<string>;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {
    const candidates = [cfg.templatesDir, path.resolve(process.cwd(), 'templates'), path.resolve(process.cwd(), 'backend', 'templates')].filter(
      (p): p is string => !!p,
    );
    this.templatesDir = candidates.find((p) => existsSync(path.join(p, 'pdf'))) ?? candidates[0]!;
    this.allowedHosts = new Set(STATIC_ALLOWED_HOSTS);
    for (const u of [cfg.cdnUrl, cfg.publicApiUrl, cfg.publicWebUrl]) {
      if (!u) continue;
      try {
        this.allowedHosts.add(new URL(u).host);
      } catch {
        this.log.warn(`Ignoring invalid URL in config: ${u}`);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.browser) return;
    const b = await this.browser.catch(() => null);
    this.browser = null;
    await b?.close().catch(() => undefined);
  }

  async template(name: string): Promise<string> {
    const cached = this.templateCache.get(name);
    if (cached !== undefined) return cached;
    const safe = name.replace(/[^a-z0-9_.-]/gi, '');
    const content = await readFile(path.join(this.templatesDir, 'pdf', safe), 'utf8');
    if (this.cfg.isProduction) this.templateCache.set(name, content);
    return content;
  }

  async renderHtml(templateName: string, data: Record<string, unknown>): Promise<string> {
    const [tpl, css] = await Promise.all([this.template(`${templateName}.html`), this.template('_base.css')]);
    return renderTemplate(tpl, { ...data, baseCss: css });
  }

  private async getBrowser(): Promise<Browser> {
    if (!this.browser) {
      this.browser = (async () => {
        const { chromium } = await import('playwright-core');
        const b = await chromium.launch({
          headless: true,
          executablePath: this.cfg.chromiumPath,
          args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none'],
        });
        b.on('disconnected', () => {
          this.browser = null;
        });
        return b;
      })();
      this.browser.catch(() => {
        this.browser = null;
      });
    }
    return this.browser;
  }

  imageUrl(url: string | null | undefined): string {
    return url && this.hostAllowed(url) ? url : '';
  }

  private hostAllowed(url: string): boolean {
    if (url.startsWith('data:') || url.startsWith('about:')) return true;
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      if (this.allowedHosts.has(u.host)) return true;
      return u.protocol === 'https:' && MEDIA_HOST_SUFFIXES.some((s) => u.hostname.endsWith(s));
    } catch {
      return false;
    }
  }

  async renderPdf(templateName: string, data: Record<string, unknown>, opts: { landscape?: boolean } = {}): Promise<Buffer> {
    const html = await this.renderHtml(templateName, data);
    const browser = await this.getBrowser();
    const context = await browser.newContext({ javaScriptEnabled: false, bypassCSP: false });
    try {
      const page = await context.newPage();
      await page.route('**/*', (route) => (this.hostAllowed(route.request().url()) ? route.continue() : route.abort()));
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 30_000 });
      await page.emulateMedia({ media: 'print' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: opts.landscape ?? false,
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' },
      });
      return Buffer.from(pdf);
    } finally {
      await context.close().catch(() => undefined);
    }
  }
}

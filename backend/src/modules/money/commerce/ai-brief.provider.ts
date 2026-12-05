import { Injectable } from '@nestjs/common';

export interface AiBriefInput {
  goal: 'awareness' | 'sales' | 'app_installs' | 'launch' | 'ugc';
  product: string;
  audience: string;
  tone: 'fun' | 'premium' | 'informative' | 'emotional';
  deliverables?: string[];
  budgetPaise?: number;
}

export interface AiBriefOutput {
  title: string;
  brief: string;
  deliverables: string[];
  hashtags: string[];
  doAndDont: { do: string[]; dont: string[] };
}

export interface AiBriefProvider {
  readonly name: string;
  generate(input: AiBriefInput): Promise<AiBriefOutput>;
}

export const AI_BRIEF_PROVIDER = Symbol('AI_BRIEF_PROVIDER');

const GOAL_LINES: Record<AiBriefInput['goal'], string> = {
  awareness: 'Introduce the product to new audiences and make it memorable.',
  sales: 'Drive purchases with a clear offer and a strong call to action.',
  app_installs: 'Show the app in use and push viewers to install it.',
  launch: 'Build hype for the launch and capture first-week demand.',
  ugc: 'Collect honest, reusable creator content for ads and the website.',
};

const TONE_LINES: Record<AiBriefInput['tone'], string> = {
  fun: 'Keep it playful, quick and trend-friendly.',
  premium: 'Keep it polished and aspirational, with clean visuals.',
  informative: 'Keep it clear and useful, with on-screen facts.',
  emotional: 'Lead with a personal story and real moments.',
};

const GOAL_TAGS: Record<AiBriefInput['goal'], string[]> = {
  awareness: ['#discover', '#newfind'],
  sales: ['#shopnow', '#deal'],
  app_installs: ['#appoftheday', '#downloadnow'],
  launch: ['#launchday', '#justdropped'],
  ugc: ['#honestreview', '#realresults'],
};

function tagOf(text: string): string {
  const words = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3);
  return words.length ? `#${words.join('')}` : '';
}

@Injectable()
export class TemplateBriefProvider implements AiBriefProvider {
  readonly name = 'template';

  async generate(input: AiBriefInput): Promise<AiBriefOutput> {
    const product = input.product.trim();
    const audience = input.audience.trim();
    const slots = input.budgetPaise ? Math.max(1, Math.min(20, Math.round(input.budgetPaise / 1_500_000))) : null;
    const deliverables = input.deliverables?.length
      ? input.deliverables.map((d) => d.trim()).filter(Boolean)
      : input.goal === 'ugc'
        ? ['3 raw vertical videos (15-30s)', '5 product photos']
        : input.goal === 'app_installs'
          ? ['1 Instagram Reel (30-45s) showing the app in use', '2 Stories with app link sticker']
          : ['1 Instagram Reel (30-45s)', '2 Stories with link sticker'];
    const title = `${product}: ${input.goal === 'launch' ? 'launch week' : input.goal === 'ugc' ? 'creator stories' : input.goal === 'sales' ? 'shop the look' : input.goal === 'app_installs' ? 'try the app' : 'creator campaign'}`;
    const brief = [
      `Goal: ${GOAL_LINES[input.goal]}`,
      `Audience: ${audience}. Speak to them directly and show why ${product} fits their day.`,
      `Tone: ${TONE_LINES[input.tone]}`,
      `Show ${product} in the first 3 seconds and mention it by name.`,
      slots ? `Budget supports about ${slots} creator${slots === 1 ? '' : 's'}.` : '',
    ].filter(Boolean).join('\n');
    const hashtags = Array.from(new Set([tagOf(product), tagOf(audience), ...GOAL_TAGS[input.goal], '#ad', '#velvetpitch'].filter(Boolean))).slice(0, 8);
    return {
      title,
      brief,
      deliverables,
      hashtags,
      doAndDont: {
        do: [
          'Use natural light, real settings and your own voice.',
          `Mention ${product} by name and show it clearly.`,
          'Add the paid-partnership label and #ad in the caption.',
        ],
        dont: [
          'Do not use reposted or stock footage.',
          'Do not share phone numbers, emails or links other than the brand link provided.',
          'Do not make medical, financial or guaranteed-results claims.',
        ],
      },
    };
  }
}

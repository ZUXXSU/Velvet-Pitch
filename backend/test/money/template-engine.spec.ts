import { describe, expect, it } from 'vitest';
import { renderTemplate } from '../../src/modules/money/domain/template-engine.js';

describe('template engine', () => {
  it('escapes values and renders raw blocks', () => {
    expect(renderTemplate('<b>{{name}}</b>{{{css}}}', { name: '<script>', css: '<i>' })).toBe('<b>&lt;script&gt;</b><i>');
  });
  it('supports nested each/if/else with parent lookups', () => {
    const tpl = '{{#each items}}[{{@number}}:{{title}}{{#if views}} {{views}}{{else}} -{{/if}} {{brand}}]{{/each}}';
    expect(renderTemplate(tpl, { brand: 'H', items: [{ title: 'A', views: '1K' }, { title: 'B', views: '' }] })).toBe('[1:A 1K H][2:B - H]');
  });
  it('does not treat identifiers that start with keywords as blocks', () => {
    expect(renderTemplate('{{ifsc}} {{bank.ifsc}} {{elsewhere}}', { ifsc: 'X', bank: { ifsc: 'Y' }, elsewhere: 'Z' })).toBe('X Y Z');
  });
  it('renders each-else for empty lists', () => {
    expect(renderTemplate('{{#each rows}}r{{else}}none{{/each}}', { rows: [] })).toBe('none');
  });
});

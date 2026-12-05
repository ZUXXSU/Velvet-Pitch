
export function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type Scope = { data: unknown; parent?: Scope; locals?: Record<string, unknown> };

function lookup(scope: Scope, path: string): unknown {
  if (path === 'this' || path === '.') return scope.data;
  if (path.startsWith('@')) {
    for (let s: Scope | undefined = scope; s; s = s.parent) {
      if (s.locals && path in s.locals) return s.locals[path];
    }
    return undefined;
  }
  const parts = path.replace(/^this\./, '').split('.');
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    let cur: unknown = s.data;
    let ok = true;
    for (const p of parts) {
      if (cur !== null && typeof cur === 'object' && p in (cur as object)) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        ok = false;
        break;
      }
    }
    if (ok) return cur;
    if (path.startsWith('this.')) return undefined;
  }
  return undefined;
}

function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  return !!v;
}

interface Node {
  type: 'text' | 'var' | 'raw' | 'each' | 'if' | 'unless';
  value: string;
  children?: Node[];
  elseChildren?: Node[];
}

const TOKEN = /\{\{\{\s*([^}]+?)\s*\}\}\}|\{\{\s*([#/]?)(?:(each|if|unless|else)\b(?![.]))?\s*([^}]*?)\s*\}\}/g;

function parse(tpl: string): Node[] {
  const root: Node[] = [];
  const stack: { node: Node; inElse: boolean }[] = [];
  const target = (): Node[] => {
    const top = stack[stack.length - 1];
    if (!top) return root;
    return top.inElse ? (top.node.elseChildren ??= []) : (top.node.children ??= []);
  };
  let last = 0;
  for (const m of tpl.matchAll(TOKEN)) {
    const idx = m.index ?? 0;
    if (idx > last) target().push({ type: 'text', value: tpl.slice(last, idx) });
    last = idx + m[0].length;
    if (m[1] !== undefined) {
      target().push({ type: 'raw', value: m[1] });
      continue;
    }
    const sigil = m[2] ?? '';
    const kw = m[3];
    const arg = (m[4] ?? '').trim();
    if (sigil === '#' && (kw === 'each' || kw === 'if' || kw === 'unless')) {
      const node: Node = { type: kw, value: arg, children: [] };
      target().push(node);
      stack.push({ node, inElse: false });
    } else if (sigil === '/' && (kw === 'each' || kw === 'if' || kw === 'unless')) {
      const top = stack.pop();
      if (!top || top.node.type !== kw) throw new Error(`Template: unexpected {{/${kw}}}`);
    } else if (!sigil && kw === 'else') {
      const top = stack[stack.length - 1];
      if (!top) throw new Error('Template: {{else}} outside a block');
      top.inElse = true;
    } else {
      target().push({ type: 'var', value: `${kw ?? ''}${kw && arg ? ' ' : ''}${arg}`.trim() });
    }
  }
  if (last < tpl.length) target().push({ type: 'text', value: tpl.slice(last) });
  if (stack.length) throw new Error(`Template: unclosed {{#${stack[stack.length - 1]!.node.type}}}`);
  return root;
}

function renderNodes(nodes: Node[], scope: Scope): string {
  let out = '';
  for (const n of nodes) {
    switch (n.type) {
      case 'text':
        out += n.value;
        break;
      case 'var':
        out += escapeHtml(lookup(scope, n.value));
        break;
      case 'raw': {
        const v = lookup(scope, n.value);
        out += v === undefined || v === null ? '' : String(v);
        break;
      }
      case 'if':
      case 'unless': {
        const cond = truthy(lookup(scope, n.value));
        const branch = (n.type === 'if' ? cond : !cond) ? n.children : n.elseChildren;
        if (branch) out += renderNodes(branch, scope);
        break;
      }
      case 'each': {
        const list = lookup(scope, n.value);
        if (Array.isArray(list) && list.length) {
          list.forEach((item, i) => {
            out += renderNodes(n.children ?? [], { data: item, parent: scope, locals: { '@index': i, '@number': i + 1 } });
          });
        } else if (n.elseChildren) {
          out += renderNodes(n.elseChildren, scope);
        }
        break;
      }
    }
  }
  return out;
}

const cache = new Map<string, Node[]>();

export function renderTemplate(tpl: string, data: unknown): string {
  let ast = cache.get(tpl);
  if (!ast) {
    ast = parse(tpl);
    if (cache.size > 64) cache.clear();
    cache.set(tpl, ast);
  }
  return renderNodes(ast, { data });
}

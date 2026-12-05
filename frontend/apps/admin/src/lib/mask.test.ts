import { describe, expect, it } from 'vitest';
import { maskEmailView, maskPhoneView } from './mask';

describe('contact masking', () => {
  it('masks emails and phones that the server returned during an earlier reveal', () => {
    expect(maskEmailView('nehaglows@velvet-demo.test')).toBe('ne*******@velvet-demo.test');
    expect(maskEmailView('ne***@velvet-demo.test')).toBe('ne***@velvet-demo.test');
    expect(maskPhoneView('+919039833302')).toBe('+91 90******02');
    expect(maskEmailView(null)).toBe('—');
  });
});

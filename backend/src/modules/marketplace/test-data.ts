const TEST_LABEL = /^(e2e|api test|api signup)\b/i;
const TEST_SLUG = /^api-test-/;
const TEST_EMAIL = /@(velvet-test|velvet-canary)\.test$/i;

export function isTestLabel(value: string | null | undefined): boolean {
  return Boolean(value && (TEST_LABEL.test(value.trim()) || TEST_SLUG.test(value.trim())));
}

export function isTestEmail(value: string | null | undefined): boolean {
  return Boolean(value && TEST_EMAIL.test(value.trim()));
}

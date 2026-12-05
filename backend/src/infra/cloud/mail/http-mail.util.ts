export async function assertOk(res: Response, provider: string): Promise<void> {
  if (res.ok) return;
  let body = '';
  try {
    body = (await res.text()).slice(0, 300);
  } catch {
  }
  throw new Error(`${provider} responded ${res.status}: ${body}`);
}

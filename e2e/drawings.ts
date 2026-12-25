import type { Page } from '@playwright/test';

export async function drawingOf(page: Page, image: string): Promise<string> {
  const address = image.slice(5, -2);
  const comma = address.indexOf(',');
  const [head, body] = [address.slice(0, comma), address.slice(comma + 1)];
  if (!address.startsWith('data:')) return (await page.request.get(address)).text();
  return head.endsWith('base64') ? Buffer.from(body, 'base64').toString() : decodeURIComponent(body);
}

import type { ErrorCode } from './protocol.ts';

const MAX_BODY = 256_000;
const IPV6_GROUPS = 8;
const COOKIE = '__Host-ryujin';
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const isRequestId = (value: unknown): value is string => typeof value === 'string' && REQUEST_ID.test(value);

export class Refusal extends Error {
  readonly status: number;
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function reply(body: unknown, status = 200, cookie?: string): Response {
  const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  if (cookie) headers.set('set-cookie', cookie);
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(body, { status, headers });
}

export function refuse({ status, code }: Refusal): Response {
  return reply({ error: code }, status);
}

export function assertOwnPage(request: Request): void {
  const site = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  const foreign = site ? site !== 'same-origin' && site !== 'none' : origin !== null && origin !== new URL(request.url).origin;
  if (foreign) throw new Refusal(403, 'origin');
}

async function readText({ body }: Request): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for await (const chunk of body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY) throw new Refusal(413, 'request');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Refusal(415, 'request');
  const text = await readText(request);
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === 'object' && body !== null) return body as Record<string, unknown>;
  } catch {
    throw new Refusal(400, 'request');
  }
  throw new Refusal(400, 'request');
}

export function readSession(request: Request): string {
  const cookies = (request.headers.get('cookie') ?? '').split(';').map((part) => part.trim());
  return cookies.find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
}

export function sessionCookie(token: string, seconds: number): string {
  return `${COOKIE}=${token}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

function homeNetworkOf(address: string): string {
  const [start = [], end = []] = address.split('::').map((half) => half.split(':').filter(Boolean));
  const skipped = Array.from({ length: Math.max(IPV6_GROUPS - start.length - end.length, 0) }, () => '0');
  return [...start, ...skipped, ...end].slice(0, IPV6_GROUPS / 2).map((group) => Number.parseInt(group, 16).toString(16)).join(':');
}

export function addressOf(request: Request): string {
  const address = request.headers.get('cf-connecting-ip') ?? 'local';
  return address.includes(':') ? homeNetworkOf(address) : address;
}

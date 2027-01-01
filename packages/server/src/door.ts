import type { ErrorCode, RoomNews } from './protocol.ts';

const TURNED_AWAY = 4000;

export function dismiss(door: WebSocket, error: ErrorCode): void {
  door.send(JSON.stringify({ type: 'refused', error } satisfies RoomNews));
  door.close(TURNED_AWAY, error);
}

export function turnAway(error: ErrorCode): Response {
  const { 0: visitor, 1: door } = new WebSocketPair();
  door.accept();
  dismiss(door, error);
  return new Response(null, { status: 101, webSocket: visitor });
}

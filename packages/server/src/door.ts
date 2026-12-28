import type { ErrorCode, RoomNews } from './protocol.ts';

const TURNED_AWAY = 4000;

export function turnAway(error: ErrorCode): Response {
  const { 0: visitor, 1: door } = new WebSocketPair();
  door.accept();
  door.send(JSON.stringify({ type: 'refused', error } satisfies RoomNews));
  door.close(TURNED_AWAY, error);
  return new Response(null, { status: 101, webSocket: visitor });
}

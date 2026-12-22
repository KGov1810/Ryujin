const SMALLEST = 130;

interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function roomAbove(text: number, width: number, top: number): Room {
  const height = Math.max(text - top, SMALLEST);
  return { x: width / 2, y: top + height / 2, width, height };
}

export type Button = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1' | 'L2' | 'R2' | 'START' | 'SELECT';

// At most 20 bytes, including SELECT: fits the default BLE ATT payload.
export const packet = (button: Button, pressed: boolean) => JSON.stringify({ b: button, v: pressed ? 1 : 0 });

export type Stick = 'L' | 'R';
export type Axes = { x: number; y: number };
export const axisPacket = (stick: Stick, x: number, y: number) => {
  const axis = (value: number) => Math.max(-100, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  // Both axes fit in 19 bytes, even at the negative extremes, for default BLE MTU.
  return JSON.stringify({ a: [stick === 'L' ? 0 : 1, axis(x), axis(y)] });
};

export function stickPosition(dx: number, dy: number, radius: number): Axes {
  if (radius <= 0 || !Number.isFinite(dx + dy + radius)) return { x: 0, y: 0 };
  const distance = Math.hypot(dx, dy);
  const magnitude = Math.min(1, distance / radius);
  if (magnitude <= 0.12) return { x: 0, y: 0 };
  const scale = ((magnitude - 0.12) / 0.88) * 100 / distance;
  return { x: Math.round(dx * scale), y: Math.round(dy * scale) };
}

export const normalizeUuid = (value: string) => {
  const lower = value.trim().toLowerCase();
  if (!/^(?:[0-9a-f]{4}|[0-9a-f]{8}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(lower)) {
    throw new Error('Configure os UUIDs válidos do serviço e da característica Bluetooth do console.');
  }
  return lower.length <= 8 ? `${lower.padStart(8, '0')}-0000-1000-8000-00805f9b34fb` : lower;
};

export type Button = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1' | 'L2' | 'R2' | 'START' | 'SELECT';

// At most 20 bytes, including SELECT: fits the default BLE ATT payload.
export const packet = (button: Button, pressed: boolean) => JSON.stringify({ b: button, v: pressed ? 1 : 0 });

export const normalizeUuid = (value: string) => {
  const lower = value.trim().toLowerCase();
  if (!/^(?:[0-9a-f]{4}|[0-9a-f]{8}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(lower)) {
    throw new Error('Configure os UUIDs válidos do serviço e da característica Bluetooth do console.');
  }
  return lower.length <= 8 ? `${lower.padStart(8, '0')}-0000-1000-8000-00805f9b34fb` : lower;
};

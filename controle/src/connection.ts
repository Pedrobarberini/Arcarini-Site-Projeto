import { isNative } from './platform';
import { normalizeUuid, packet } from './protocol';
import type { Button } from './protocol';
export type { Button } from './protocol';
export type Settings = { url: string; service: string; characteristic: string; vibration: boolean; sounds: boolean };
export const defaults: Settings = { url: 'ws://192.168.4.1:81', service: '', characteristic: '', vibration: true, sounds: false };
export type Connection = { name: string; send: (button: Button, pressed: boolean) => void; close: () => void };

export async function connectWifi(url: string, onClose: () => void): Promise<Connection> {
  const parsed = new URL(url);
  if (!['ws:', 'wss:'].includes(parsed.protocol)) throw new Error('Use um endereço ws:// ou wss:// para o console.');
  if (!isNative() && location.protocol === 'https:' && parsed.protocol === 'ws:') throw new Error('Esta página usa HTTPS. Configure um endereço wss:// no console ou execute o app localmente para usar ws://.');
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(parsed.href);
    const timeout = window.setTimeout(() => { socket.close(); reject(new Error('O console não respondeu. Confira o endereço e se os dispositivos estão na mesma rede.')); }, 8000);
    socket.onopen = () => {
      clearTimeout(timeout);
      resolve({ name: parsed.hostname, send: (button, pressed) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(packet(button, pressed));
      }, close: () => socket.close() });
    };
    socket.onerror = () => { clearTimeout(timeout); reject(new Error('Não foi possível conectar. Confira a rede, o endereço e o servidor WebSocket do console.')); };
    socket.onclose = () => { clearTimeout(timeout); reject(new Error('A conexão com o console foi encerrada.')); onClose(); };
  });
}

interface Characteristic { writeValueWithResponse?: (data: Uint8Array<ArrayBuffer>) => Promise<void>; writeValueWithoutResponse?: (data: Uint8Array<ArrayBuffer>) => Promise<void>; properties: { write: boolean; writeWithoutResponse: boolean } }
interface BLEDevice { name?: string; gatt?: { connected: boolean; connect: () => Promise<{getPrimaryService: (id: string) => Promise<{getCharacteristic: (id: string) => Promise<Characteristic>}>}>; disconnect: () => void }; addEventListener: (event: string, listener: () => void) => void }
export async function connectBluetooth(settings: Settings, onClose: () => void): Promise<Connection> {
  const serviceId = normalizeUuid(settings.service);
  const characteristicId = normalizeUuid(settings.characteristic);
  if (isNative()) {
    const { connectNativeBluetooth } = await import('./native-bluetooth');
    return connectNativeBluetooth(serviceId, characteristicId, onClose);
  }
  const bluetooth = (navigator as Navigator & {bluetooth?: {requestDevice: (options: unknown) => Promise<BLEDevice>}}).bluetooth;
  if (!bluetooth) throw new Error('Bluetooth BLE não está disponível neste navegador. Use Chrome ou Edge compatível em um contexto seguro (HTTPS ou localhost).');
  const device = await bluetooth.requestDevice({ filters: [{ services: [serviceId] }] });
  try {
    if (!device.gatt) throw new Error('Este dispositivo não oferece Bluetooth BLE GATT.');
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(serviceId);
    const characteristic = await service.getCharacteristic(characteristicId);
    if (!characteristic.properties.write && !characteristic.properties.writeWithoutResponse) throw new Error('A característica Bluetooth não permite escrita.');
    let queue = Promise.resolve();
    let closed = false;
    device.addEventListener('gattserverdisconnected', () => { closed = true; onClose(); });
    return { name: device.name || 'Console Bluetooth', send: (button, pressed) => {
      const data = new TextEncoder().encode(packet(button, pressed));
      queue = queue.then(async () => {
        if (closed) return;
        if (characteristic.properties.write && characteristic.writeValueWithResponse) await characteristic.writeValueWithResponse(data);
        else if (characteristic.writeValueWithoutResponse) await characteristic.writeValueWithoutResponse(data);
      }).catch(() => { closed = true; device.gatt?.disconnect(); onClose(); });
    }, close: () => { void queue.finally(() => device.gatt?.disconnect()); } };
  } catch (error) { device.gatt?.disconnect(); throw error; }
}

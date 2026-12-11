import { BleClient } from '@capacitor-community/bluetooth-le';
import type { Connection } from './connection';
import { packet } from './protocol';

export async function connectNativeBluetooth(service: string, characteristic: string, onClose: () => void): Promise<Connection> {
  await BleClient.initialize({ androidNeverForLocation: true });
  if (!await BleClient.isEnabled()) throw new Error('Ative o Bluetooth do dispositivo para conectar ao console.');
  const device = await BleClient.requestDevice({ services: [service] });
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    onClose();
  };

  try {
    await BleClient.connect(device.deviceId, finish, { timeout: 10000 });
    const services = await BleClient.getServices(device.deviceId);
    const target = services.find(item => item.uuid.toLowerCase() === service)?.characteristics.find(item => item.uuid.toLowerCase() === characteristic);
    if (!target || (!target.properties.write && !target.properties.writeWithoutResponse)) {
      throw new Error('A característica Bluetooth configurada não foi encontrada ou não permite escrita.');
    }
    if (closed) throw new Error('O console desconectou durante o pareamento. Tente novamente.');
    let queue = Promise.resolve();
    let closing = false;

    return {
      name: device.name || 'Console Bluetooth',
      send: (button, pressed) => {
        if (closed || closing) return;
        const bytes = new TextEncoder().encode(packet(button, pressed));
        const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        queue = queue.then(async () => {
          if (closed) return;
          if (target.properties.write) await BleClient.write(device.deviceId, service, characteristic, data, { timeout: 3000 });
          else await BleClient.writeWithoutResponse(device.deviceId, service, characteristic, data, { timeout: 3000 });
        }).catch(() => {
          finish();
          void BleClient.disconnect(device.deviceId).catch(() => {});
        });
      },
      close: () => {
        if (closing) return;
        closing = true;
        // Flush queued releases before disconnecting the native transport.
        void queue.then(() => BleClient.disconnect(device.deviceId)).catch(() => {}).finally(finish);
      },
    };
  } catch (error) {
    await BleClient.disconnect(device.deviceId).catch(() => {});
    throw error;
  }
}

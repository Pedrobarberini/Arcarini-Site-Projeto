import { beforeEach, describe, expect, it, vi } from 'vitest';
const ble = vi.hoisted(() => ({ initialize: vi.fn(), isEnabled: vi.fn(), requestDevice: vi.fn(), connect: vi.fn(), getServices: vi.fn(), disconnect: vi.fn(), write: vi.fn(), writeWithoutResponse: vi.fn() }));
vi.mock('@capacitor-community/bluetooth-le', () => ({ BleClient: ble }));
import { connectNativeBluetooth } from '../../src/native-bluetooth';
import { normalizeUuid, packet } from '../../src/protocol';
const service = normalizeUuid('ffe0');
const characteristic = normalizeUuid('ffe1');
const services = (write = true) => [{ uuid: service, characteristics: [{ uuid: characteristic, properties: { write, writeWithoutResponse: !write } }] }];
const decode = (data: DataView) => JSON.parse(new TextDecoder().decode(data));
beforeEach(() => {
  vi.resetAllMocks();
  ble.initialize.mockResolvedValue(undefined);
  ble.isEnabled.mockResolvedValue(true);
  ble.requestDevice.mockResolvedValue({deviceId:'console-1',name:'arcarini'});
  ble.connect.mockResolvedValue(undefined);
  ble.getServices.mockResolvedValue(services());
  ble.disconnect.mockResolvedValue(undefined);
  ble.write.mockResolvedValue(undefined);
  ble.writeWithoutResponse.mockResolvedValue(undefined);
});

describe('Capacitor BLE transport', () => {
  it('serializes native writes and flushes the release before disconnecting', async () => {
    const events: unknown[] = [];
    let finishFirst: () => void = () => {};
    ble.write.mockImplementationOnce((_device, _service, _char, data) => { events.push(decode(data)); return new Promise<void>(resolve => { finishFirst = resolve; }); });
    ble.write.mockImplementationOnce(async (_device, _service, _char, data) => { events.push(decode(data)); });
    ble.disconnect.mockImplementation(async () => { events.push('disconnect'); });
    const close = vi.fn();
    const connection = await connectNativeBluetooth(service, characteristic, close);
    connection.send('A',true); connection.send('A',false); connection.close();
    await vi.waitFor(() => expect(events).toEqual([{b:'A',v:1}]));
    finishFirst();
    await vi.waitFor(() => expect(events).toEqual([{b:'A',v:1},{b:'A',v:0},'disconnect']));
    expect(close).toHaveBeenCalledTimes(1);
    connection.send('B',true);
    expect(ble.write).toHaveBeenCalledTimes(2);
  });

  it('supports write-without-response characteristics', async () => {
    ble.getServices.mockResolvedValue(services(false));
    const connection = await connectNativeBluetooth(service, characteristic, vi.fn());
    connection.send('SELECT',true);
    await vi.waitFor(() => expect(ble.writeWithoutResponse).toHaveBeenCalledTimes(1));
    expect(decode(ble.writeWithoutResponse.mock.calls[0][3])).toEqual({b:'SELECT',v:1});
    expect(ble.write).not.toHaveBeenCalled();
    connection.close();
  });

  it('disconnects and reports a native write failure once', async () => {
    ble.write.mockRejectedValue(new Error('Connection lost'));
    const close = vi.fn();
    const connection = await connectNativeBluetooth(service, characteristic, close);
    connection.send('UP',true); connection.send('A',true);
    await vi.waitFor(() => expect(ble.disconnect).toHaveBeenCalled());
    ble.connect.mock.calls[0][1]();
    expect(close).toHaveBeenCalledTimes(1);
    expect(ble.write).toHaveBeenCalledTimes(1);
  });

  it('rejects consoles without the configured writable characteristic', async () => {
    ble.getServices.mockResolvedValue([]);
    await expect(connectNativeBluetooth(service, characteristic, vi.fn())).rejects.toThrow('não permite escrita');
    expect(ble.disconnect).toHaveBeenCalledWith('console-1');
  });

  it('reports disabled Bluetooth before starting the scanner', async () => {
    ble.isEnabled.mockResolvedValue(false);
    await expect(connectNativeBluetooth(service, characteristic, vi.fn())).rejects.toThrow('Ative o Bluetooth');
    expect(ble.requestDevice).not.toHaveBeenCalled();
  });

  it('normalizes UUIDs and keeps every supported input within the default BLE payload', () => {
    expect(normalizeUuid(' FFE0 ')).toBe(service);
    expect(normalizeUuid('12345678')).toBe('12345678-0000-1000-8000-00805f9b34fb');
    expect(() => normalizeUuid('not-a-uuid')).toThrow();
    for (const button of ['UP','DOWN','LEFT','RIGHT','A','B','X','Y','L1','R1','L2','R2','START','SELECT'] as const) {
      expect(new TextEncoder().encode(packet(button,true)).byteLength).toBeLessThanOrEqual(20);
    }
  });
});


it('sends both native stick axes and flushes the center commands before disconnecting', async () => {
  const events:unknown[]=[];
  ble.write.mockImplementation(async (_device,_service,_char,data)=>{events.push(decode(data));});
  ble.disconnect.mockImplementation(async()=>{events.push('disconnect');});
  const connection=await connectNativeBluetooth(service,characteristic,vi.fn());
  connection.sendAxes('L',100,-50);
  await vi.waitFor(()=>expect(events).toContainEqual({a:[0,100,-50]}));
  connection.sendAxes('R',-40,70);
  await vi.waitFor(()=>expect(events).toContainEqual({a:[1,-40,70]}));
  connection.sendAxes('L',0,0);connection.sendAxes('R',0,0);connection.close();
  await vi.waitFor(()=>expect(events.at(-1)).toBe('disconnect'));
  expect(events).toContainEqual({a:[0,0,0]});expect(events).toContainEqual({a:[1,0,0]});
});

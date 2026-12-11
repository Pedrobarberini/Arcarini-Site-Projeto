import { test, expect } from '@playwright/test';
import { WebSocketServer } from 'ws';
let server: WebSocketServer;
let packets: { b: string; v: number }[] = [];
test.beforeAll(() => { server = new WebSocketServer({ port: 3101 }); server.on('connection', socket => socket.on('message', data => packets.push(JSON.parse(data.toString())))); });
test.afterAll(() => { server.clients.forEach(client => client.terminate()); server.close(); });
test.beforeEach(async ({ page }) => { packets = []; await page.goto('/'); });

test('demo, simultaneous keys and automatic button release', async ({ page }) => {
  await page.getByRole('button', { name: 'Experimentar controle' }).click();
  await expect(page.getByText('Modo demonstração', { exact: true })).toBeVisible();
  await page.keyboard.down('ArrowUp'); await page.keyboard.down('k');
  await expect(page.getByRole('button', { name: 'Botão UP', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Botão A', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(0);
  await page.keyboard.up('ArrowUp'); await page.keyboard.up('k');
  await page.getByRole('button', { name: 'Atividade', exact: true }).click();
  await expect(page.getByText('A · teste em demonstração', { exact: true })).toBeVisible();
});

test('Wi-Fi sends presses, preserves overlapping sources, releases on disconnect', async ({ page }) => {
  await page.getByRole('tab', { name: 'Wi-Fi' }).click();
  await page.getByRole('textbox', { name: 'Endereço do console', exact: true }).fill('ws://localhost:3101');
  await page.getByRole('button', { name: 'Conectar console', exact: true }).click();
  await expect(page.getByText('Console conectado', { exact: true })).toBeVisible();
  await page.keyboard.down('w'); await page.keyboard.down('ArrowUp'); await page.keyboard.up('w');
  await expect(page.getByRole('button', { name: 'Botão UP', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('k');
  await expect.poll(() => packets).toEqual([{b:'UP',v:1},{b:'UP',v:0},{b:'A',v:1}]);
  await page.getByRole('button', { name: 'Desconectar console' }).click();
  await expect.poll(() => packets.at(-1)).toEqual({b:'A',v:0});
  await expect(page.getByText('Console desconectado', { exact: true })).toBeVisible();
  await page.keyboard.up('k');
});

test('every visible gamepad button sends a complete press and release', async ({ page }) => {
  await page.getByRole('tab', { name:'Wi-Fi' }).click();
  await page.getByRole('textbox', { name:'Endereço do console', exact:true }).fill('ws://localhost:3101');
  await page.getByRole('button', { name:'Conectar console', exact:true }).click();
  await expect(page.getByText('Console conectado', { exact:true })).toBeVisible();
  const buttons = ['UP','DOWN','LEFT','RIGHT','A','B','X','Y','L1','R1','L2','R2','START','SELECT'];
  for (const button of buttons) await page.getByRole('button', { name:`Botão ${button}`, exact:true }).click();
  await expect.poll(() => packets).toEqual(buttons.flatMap(b => [{b,v:1},{b,v:0}]));
  expect(Math.max(...packets.map(p => new TextEncoder().encode(JSON.stringify(p)).length))).toBeLessThanOrEqual(20);
});

test('BLE normalizes UUIDs and writes ordered GATT commands with a simulated device', async ({ page }) => {
  await page.evaluate(() => {
    const records: unknown[] = []; (window as any).__ble = records;
    Object.defineProperty(navigator, 'bluetooth', { configurable:true, value:{ requestDevice: async (options: unknown) => {
      records.push(options);
      return { name:'Arcarini Test', addEventListener:()=>{}, gatt:{ disconnect:()=>{}, connect: async()=>({getPrimaryService:async(id:string)=>{records.push(id); return {getCharacteristic:async(id:string)=>{records.push(id); return {properties:{write:true},writeValueWithResponse:async(data:Uint8Array)=>records.push(JSON.parse(new TextDecoder().decode(data)))}}}}}) }};
    } } });
  });
  await page.getByRole('button', { name: 'Configurar Bluetooth BLE' }).click();
  await page.getByLabel('UUID do serviço Bluetooth').fill('ffe0');
  await page.getByLabel('UUID da característica de escrita').fill('ffe1');
  await page.getByRole('button', { name:'Salvar configurações' }).click();
  await page.getByRole('button', { name:'Conectar console', exact:true }).click();
  await expect(page.getByText('Arcarini Test', { exact:true })).toBeVisible();
  await page.getByRole('button', { name:'Botão A', exact:true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__ble.slice(-2))).toEqual([{b:'A',v:1},{b:'A',v:0}]);
  expect(await page.evaluate(() => (window as any).__ble[1])).toBe('0000ffe0-0000-1000-8000-00805f9b34fb');
});

test('settings persist, dialog keyboard is isolated, layouts fit mobile and desktop', async ({ page }) => {
  await page.getByRole('button', { name:'Configurações', exact:true }).click();
  await page.getByRole('switch', { name:'Sons dos botões' }).click();
  await page.reload();
  await page.getByRole('button', { name:'Configurações', exact:true }).click();
  await expect(page.getByRole('switch', { name:'Sons dos botões' })).toHaveAttribute('aria-checked','true');
  await page.getByRole('button', { name:'Controle', exact:true }).click();
  await page.getByRole('button', { name:'Usar teclado' }).click();
  await page.keyboard.press('k');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(0);
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 950 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:`test-results/arcarini-${width}.png`,fullPage:true});
  }
});

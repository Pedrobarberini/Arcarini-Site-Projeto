import { test, expect } from '@playwright/test';
import { WebSocketServer } from 'ws';
let server: WebSocketServer;
let packets: { b?: string; v?: number; a?: [number,number,number] }[] = [];
test.beforeAll(() => { server = new WebSocketServer({ port: 3101 }); server.on('connection', socket => socket.on('message', data => packets.push(JSON.parse(data.toString())))); });
test.afterAll(() => { server.clients.forEach(client => client.terminate()); server.close(); });
test.beforeEach(async ({ page }) => { packets = []; await page.goto('/'); });

test('demo, simultaneous keys and automatic button release', async ({ page }) => {
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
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
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
  await page.getByRole('tab', { name: 'Wi-Fi' }).click();
  await page.getByRole('textbox', { name: 'Endereço do console', exact: true }).fill('ws://localhost:3101');
  await page.getByRole('button', { name: 'Conectar console', exact: true }).click();
  await expect(page.getByText('Console conectado', { exact: true })).toBeVisible();
  await page.keyboard.down('w'); await page.keyboard.down('ArrowUp'); await page.keyboard.up('w');
  await expect(page.getByRole('button', { name: 'Botão UP', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('k');
  await expect.poll(() => packets).toEqual([{b:'UP',v:1},{b:'UP',v:0},{b:'A',v:1}]);
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
  await page.getByRole('button', { name: 'Desconectar console' }).click();
  await page.getByRole('dialog').getByRole('button', { name:'Fechar', exact:true }).click();
  await expect.poll(() => packets.at(-1)).toEqual({b:'A',v:0});
  await expect(page.getByText('Console desconectado', { exact: true })).toBeVisible();
  await page.keyboard.up('k');
});

test('every visible gamepad button sends a complete press and release', async ({ page }) => {
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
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
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
  await page.getByRole('button', { name: 'Configurar Bluetooth BLE' }).click();
  await page.getByLabel('UUID do serviço Bluetooth').fill('ffe0');
  await page.getByLabel('UUID da característica de escrita').fill('ffe1');
  await page.getByRole('button', { name:'Salvar configurações' }).click();
  await page.getByRole('button', { name:'Conectar console', exact:true }).click();
  await expect(page.getByText('Console conectado', { exact:true })).toBeVisible();
  await page.getByRole('button', { name:'Botão A', exact:true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__ble.slice(-2))).toEqual([{b:'A',v:1},{b:'A',v:0}]);
  expect(await page.evaluate(() => (window as any).__ble[1])).toBe('0000ffe0-0000-1000-8000-00805f9b34fb');
  await page.getByRole('group',{name:'Analógico direito',exact:true}).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window as any).__ble.slice(-2))).toEqual([{a:[1,100,0]},{a:[1,0,0]}]);
});

test('settings persist, dialog keyboard is isolated, layouts fit mobile and desktop', async ({ page }) => {
  await page.getByRole('button', { name:'Configurações', exact:true }).click();
  await page.getByRole('switch', { name:'Sons dos botões' }).click();
  await page.reload();
  await page.getByRole('button', { name:'Configurações', exact:true }).click();
  await expect(page.getByRole('switch', { name:'Sons dos botões' })).toHaveAttribute('aria-checked','true');
  await page.getByRole('dialog').getByRole('button', { name:'Fechar', exact:true }).click();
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


test('large landscape controls fit the viewport and portrait asks for rotation', async ({ page }) => {
  for (const size of [{width:1280,height:720},{width:844,height:390},{width:667,height:375},{width:568,height:320},{width:740,height:280}]) {
    await page.setViewportSize(size);
    await expect(page.locator('.gamepad')).toBeVisible();
    expect(await page.evaluate(() => ({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight}))).toEqual({w:size.width,h:size.height});
    const boxes=await page.locator('.gamepad button:visible, .gamepad .analog-stick:visible').evaluateAll(buttons => buttons.map(button=>{const box=button.getBoundingClientRect();const center=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);return {x:box.x,y:box.y,w:box.width,h:box.height,reachable:button===center||button.contains(center)};}));
    expect(boxes).toHaveLength(size.width >= 660 ? 16 : 12);
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x+box.w).toBeLessThanOrEqual(size.width);expect(box.y+box.h).toBeLessThanOrEqual(size.height);
      expect(box.w).toBeGreaterThanOrEqual(44);expect(box.h).toBeGreaterThanOrEqual(38);expect(box.reachable).toBe(true);
    }
    await page.screenshot({path:`test-results/landscape-${size.width}.png`});
  }
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByText('Gire o celular para jogar.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Botão A',exact:true})).not.toBeVisible();
  await page.getByRole('button',{name:'Conectar console',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Bluetooth'})).toBeVisible();
});

test('changing orientation releases held commands and supports two simultaneous touches', async ({ browser }) => {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const page=await context.newPage();
  await page.goto('/');
  const a=await page.getByRole('button',{name:'Botão A',exact:true}).boundingBox();
  const up=await page.getByRole('button',{name:'Botão UP',exact:true}).boundingBox();
  const client=await context.newCDPSession(page);
  const touchPoints=[{x:a!.x+a!.width/2,y:a!.y+a!.height/2,id:1},{x:up!.x+up!.width/2,y:up!.y+up!.height/2,id:2}];
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(2);
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(0);
  await page.keyboard.down('k');
  await expect(page.getByRole('button',{name:'Botão A',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(0);
  await context.close();
});


test('analog drags send proportional Wi-Fi values and always return to neutral', async ({ page }) => {
  await page.setViewportSize({width:844,height:390});
  await page.getByRole('button',{name:'Conexão',exact:true}).click();
  await page.getByRole('tab',{name:'Wi-Fi'}).click();
  await page.getByRole('textbox',{name:'Endereço do console',exact:true}).fill('ws://localhost:3101');
  await page.getByRole('button',{name:'Conectar console',exact:true}).click();
  for (const [name,index] of [['esquerdo',0],['direito',1]] as const) {
    const stick=page.getByRole('group',{name:`Analógico ${name}`,exact:true});
    const box=(await stick.boundingBox())!;
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down();
    await page.mouse.move(box.x+box.width*.7,box.y+box.height*.35,{steps:4});
    await expect.poll(()=>packets.some(p=>p.a?.[0]===index&&p.a[1]>0&&p.a[2]<0)).toBe(true);
    await page.mouse.up();
    await expect.poll(()=>packets.filter(p=>p.a?.[0]===index).at(-1)?.a).toEqual([index,0,0]);
    await expect(stick).toHaveAttribute('data-x','0');
    // Blur must release a stick even while the physical pointer remains down.
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down();
    await page.mouse.move(box.x+box.width*1.5,box.y+box.height/2);
    await expect(stick).toHaveAttribute('data-x','100');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await expect(stick).toHaveAttribute('data-x','0');
    await expect.poll(()=>packets.filter(p=>p.a?.[0]===index).at(-1)?.a).toEqual([index,0,0]);
    await page.mouse.up();
  }
  for(const p of packets.filter(p=>p.a))expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThanOrEqual(20);
});

test('two independent touch sticks work together with an action button', async ({ browser }) => {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const page=await context.newPage();await page.goto('/');
  const left=page.getByRole('group',{name:'Analógico esquerdo',exact:true});
  const right=page.getByRole('group',{name:'Analógico direito',exact:true});
  const l=(await left.boundingBox())!,r=(await right.boundingBox())!,a=(await page.getByRole('button',{name:'Botão A',exact:true}).boundingBox())!;
  const client=await context.newCDPSession(page);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:l.x+l.width*.8,y:l.y+l.height/2,id:1},{x:r.x+r.width/2,y:r.y+r.height*.2,id:2},{x:a.x+a.width/2,y:a.y+a.height/2,id:3}]});
  await expect(left).toHaveAttribute('data-x','100');await expect(right).toHaveAttribute('data-y','-100');
  await expect(page.getByRole('button',{name:'Botão A',exact:true})).toHaveAttribute('aria-pressed','true');
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await expect(left).toHaveAttribute('data-x','0');await expect(right).toHaveAttribute('data-y','0');
  await expect(page.locator('.gamepad button[aria-pressed="true"]')).toHaveCount(0);
  await page.setViewportSize({width:568,height:320});
  await page.getByRole('switch',{name:'Usar direcional',exact:true}).click();
  await expect(page.getByRole('button',{name:'Botão UP',exact:true})).toBeVisible();
  await expect(left).not.toBeVisible();
  await expect(right).toBeVisible();
  await context.close();
});

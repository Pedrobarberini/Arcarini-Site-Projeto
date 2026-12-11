import { expect, it } from 'vitest';
import { axisPacket, stickPosition } from '../../src/protocol';
import { createWriteQueue } from '../../src/write-queue';
it('applies a circular range, deadzone, proportional values and both axis signs', () => {
  expect(stickPosition(2,2,50)).toEqual({x:0,y:0});
  expect(stickPosition(50,0,50)).toEqual({x:100,y:0});
  expect(stickPosition(0,-100,50)).toEqual({x:0,y:-100});
  const half=stickPosition(25,0,50);expect(half.x).toBeGreaterThan(30);expect(half.x).toBeLessThan(60);
  const diagonal=stickPosition(200,-200,50);expect(diagonal).toEqual({x:71,y:-71});
  expect(stickPosition(NaN,0,50)).toEqual({x:0,y:0});
});
it('encodes both analogs into BLE-safe packets without changing digital commands', () => {
  for(const stick of ['L','R'] as const)for(const x of [-100,0,100])for(const y of [-100,0,100]) {
    const data=axisPacket(stick,x,y);expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(20);
    expect(JSON.parse(data)).toEqual({a:[stick==='L'?0:1,x,y]});
  }
  expect(JSON.parse(axisPacket('L',Infinity,-500))).toEqual({a:[0,0,-100]});
});
it('coalesces slow analog writes while retaining digital transitions and final neutral', async () => {
  const writes:string[]=[];let resolveFirst:()=>void=()=>{};
  const queue=createWriteQueue(async data=>{writes.push(data);if(writes.length===1)await new Promise<void>(resolve=>{resolveFirst=resolve;});},()=>{throw new Error('Unexpected write error');});
  queue.push('L initial','L');
  for(let i=0;i<100;i++)queue.push('L '+i,'L');
  queue.push('A down');queue.push('L neutral','L');queue.push('A up');queue.push('R neutral','R');
  expect(writes).toEqual(['L initial']);resolveFirst();await queue.flush();
  expect(writes).toEqual(['L initial','A down','L neutral','A up','R neutral']);
});

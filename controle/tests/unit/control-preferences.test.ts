import { expect,it } from 'vitest';
import { defaultGestures,dragGesture,normalizeControls,supportsButton } from '../../src/control-preferences';
it('validates persisted profiles, clamps gesture timing and removes unsupported mappings',()=>{
  const value=normalizeControls({model:'nes',gestures:{enabled:true,distance:-100,holdDelay:9999,mappings:{...defaultGestures.mappings,tap:'X',hold:'L1'}}});
  expect(value.model).toBe('nes');expect(value.gestures.distance).toBe(20);expect(value.gestures.holdDelay).toBe(800);expect(value.gestures.mappings.tap).toBe('NONE');expect(value.gestures.mappings.hold).toBe('NONE');
  expect(normalizeControls({model:'__proto__'}).model).toBe('arcarini');
  expect(normalizeControls(null).gestures.enabled).toBe(false);
  expect(supportsButton('snes','L2')).toBe(false);expect(supportsButton('snes','L1')).toBe(true);
});
it('requires the configured swipe distance and resolves the dominant direction',()=>{
  expect(dragGesture(8,8,40)).toBe(null);expect(dragGesture(50,10,40)).toBe('right');expect(dragGesture(-50,10,40)).toBe('left');expect(dragGesture(10,-70,40)).toBe('up');expect(dragGesture(10,70,40)).toBe('down');
});

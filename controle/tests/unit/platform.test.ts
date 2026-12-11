import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ isNative:vi.fn(), impact:vi.fn(), addListener:vi.fn(), remove:vi.fn() }));
vi.mock('@capacitor/core', () => ({Capacitor:{isNativePlatform:mocks.isNative}}));
vi.mock('@capacitor/haptics', () => ({Haptics:{impact:mocks.impact},ImpactStyle:{Light:'LIGHT'}}));
vi.mock('@capacitor/app', () => ({App:{addListener:mocks.addListener}}));
import { buttonFeedback, onAppBackground } from '../../src/platform';
beforeEach(() => {vi.resetAllMocks();mocks.isNative.mockReturnValue(true);mocks.impact.mockResolvedValue(undefined);mocks.remove.mockResolvedValue(undefined);});

it('uses the native haptics plugin', () => {
  buttonFeedback();
  expect(mocks.impact).toHaveBeenCalledWith({style:'LIGHT'});
});

it('releases input only when the native app becomes inactive and removes the listener', async () => {
  mocks.addListener.mockResolvedValue({remove:mocks.remove});
  const callback=vi.fn();
  const dispose=onAppBackground(callback);
  await Promise.resolve();
  const listener=mocks.addListener.mock.calls[0][1];
  listener({isActive:true}); expect(callback).not.toHaveBeenCalled();
  listener({isActive:false}); expect(callback).toHaveBeenCalledTimes(1);
  dispose(); expect(mocks.remove).toHaveBeenCalledOnce();
  listener({isActive:false}); expect(callback).toHaveBeenCalledTimes(1);
});

it('cleans up a listener that finishes registering after the component unmounts', async () => {
  let register: (handle: {remove:typeof mocks.remove}) => void = () => {};
  mocks.addListener.mockReturnValue(new Promise(resolve => {register=resolve;}));
  const dispose=onAppBackground(vi.fn());
  dispose(); register({remove:mocks.remove});
  await Promise.resolve(); expect(mocks.remove).toHaveBeenCalledOnce();
});

it('does not register native lifecycle listeners in the browser', () => {
  mocks.isNative.mockReturnValue(false);
  onAppBackground(vi.fn())();
  expect(mocks.addListener).not.toHaveBeenCalled();
});

import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export const isNative = () => Capacitor.isNativePlatform();

export function buttonFeedback() {
  if (isNative()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  else navigator.vibrate?.(15);
}

export function onAppBackground(callback: () => void): () => void {
  if (!isNative()) return () => {};
  let disposed = false;
  let listener: PluginListenerHandle | undefined;
  void App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive && !disposed) callback();
  }).then(handle => {
    if (disposed) void handle.remove();
    else listener = handle;
  }).catch(() => {});
  return () => { disposed = true; void listener?.remove(); };
}

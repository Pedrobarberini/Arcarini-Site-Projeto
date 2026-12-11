import type { Button } from './protocol';

export type Model = 'arcarini' | 'snes' | 'nes';
export const models = {
  arcarini: { name: 'Arcarini', description: 'Dois analógicos, direcional, A/B/X/Y e quatro gatilhos.', buttons: ['UP','DOWN','LEFT','RIGHT','A','B','X','Y','L1','R1','L2','R2','START','SELECT'] as Button[] },
  snes: { name: 'Super Nintendo', description: 'Direcional, A/B/X/Y, L/R, Start e Select.', buttons: ['UP','DOWN','LEFT','RIGHT','A','B','X','Y','L1','R1','START','SELECT'] as Button[] },
  nes: { name: 'Nintendinho', description: 'Direcional, A/B, Start e Select. O clássico de 8 bits.', buttons: ['UP','DOWN','LEFT','RIGHT','A','B','START','SELECT'] as Button[] },
};
export const gestureNames = { up:'Deslizar para cima', down:'Deslizar para baixo', left:'Deslizar para a esquerda', right:'Deslizar para a direita', tap:'Toque', hold:'Toque longo' };
export type Gesture = keyof typeof gestureNames;
export type GestureAction = Button | 'NONE';
export type GestureSettings = { enabled: boolean; distance: number; holdDelay: number; mappings: Record<Gesture, GestureAction> };
export type ControlPreferences = { model: Model; gestures: GestureSettings };
export const defaultGestures: GestureSettings = { enabled:false, distance:40, holdDelay:400, mappings:{up:'UP',down:'DOWN',left:'LEFT',right:'RIGHT',tap:'A',hold:'B'} };
export const supportsButton = (model: Model, button: string): button is Button => models[model].buttons.includes(button as Button);
const buttonLabels: Partial<Record<GestureAction,string>> = {UP:'↑ Cima',DOWN:'↓ Baixo',LEFT:'← Esquerda',RIGHT:'→ Direita',NONE:'Sem ação',L1:'L / L1',R1:'R / R1'};
export const buttonName = (button: GestureAction) => buttonLabels[button] || button;
export function normalizeControls(value: unknown): ControlPreferences {
  const saved = value && typeof value === 'object' ? value as Partial<ControlPreferences> : {};
  const model: Model = saved.model && Object.hasOwn(models, saved.model) ? saved.model : 'arcarini';
  const gestures = saved.gestures;
  const mappings = {...defaultGestures.mappings};
  for (const key of Object.keys(gestureNames) as Gesture[]) {
    const action = gestures?.mappings?.[key] ?? mappings[key];
    mappings[key] = action === 'NONE' || supportsButton(model, action) ? action : 'NONE';
  }
  return { model, gestures: {
    enabled: gestures?.enabled === true,
    distance: Number.isFinite(gestures?.distance) ? Math.max(20,Math.min(100,gestures!.distance)) : defaultGestures.distance,
    holdDelay: Number.isFinite(gestures?.holdDelay) ? Math.max(250,Math.min(800,gestures!.holdDelay)) : defaultGestures.holdDelay,
    mappings,
  }};
}
export function loadControls(): ControlPreferences {
  try { return normalizeControls(JSON.parse(localStorage.getItem('arcarini-controls') || '{}')); }
  catch { return normalizeControls({}); }
}
export function dragGesture(dx: number, dy: number, threshold: number): Gesture | null {
  if (Math.hypot(dx,dy) < threshold) return null;
  return Math.abs(dx) >= Math.abs(dy) ? dx >= 0 ? 'right' : 'left' : dy >= 0 ? 'down' : 'up';
}

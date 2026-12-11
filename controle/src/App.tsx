import { useEffect, useRef, useState } from 'react';
import type { ReactNode, PointerEvent } from 'react';
import { Gamepad2, Hand, CircleDot, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Bluetooth, Check, ChevronRight, CircleHelp, Command, History, Keyboard, Link2, LoaderCircle, Maximize2, Radio, RotateCw, Settings2, ShieldCheck, Unplug, Volume2, Wifi, X } from 'lucide-react';
import { connectBluetooth, connectWifi, defaults } from './connection';
import type { Button, Connection, Settings } from './connection';
import type { Axes, Stick } from './protocol';
import AnalogStick from './AnalogStick';
import GesturePad from './GesturePad';
import { buttonName, defaultGestures, gestureNames, loadControls, models, normalizeControls, supportsButton } from './control-preferences';
import type { ControlPreferences, Gesture, GestureAction, GestureSettings, Model } from './control-preferences';
import { buttonFeedback, isNative, onAppBackground } from './platform';

type Page = 'Controle' | 'Dispositivos' | 'Atividade' | 'Configurações';
type Entry = { id: number; time: string; text: string };
const keyMap: Record<string, Button> = { ArrowUp:'UP', ArrowDown:'DOWN', ArrowLeft:'LEFT', ArrowRight:'RIGHT', w:'UP', s:'DOWN', a:'LEFT', d:'RIGHT', j:'X', k:'A', l:'B', i:'Y', q:'L1', e:'R1', '1':'L2', '3':'R2', Enter:'START', Shift:'SELECT' };
function loadSettings(): Settings { try { return { ...defaults, ...JSON.parse(localStorage.getItem('arcarini-settings') || '{}') }; } catch { return defaults; } }
function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={wide ? 'wide-dialog' : undefined} onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Fechar"><X size={20}/></button></div>{children}</dialog>;
}
function Logo({ small = false }: { small?: boolean }) { return <span className={'brand ' + (small ? 'brand-small' : '')}><span className="brand-symbol"><i/><b/></span>{!small && <span>arcarini<span className="brand-dot">.</span></span>}</span>; }

export default function App() {
  const [page, setPage] = useState<Page>('Controle');
  const [mode, setMode] = useState<'bluetooth' | 'wifi'>('bluetooth');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [draft, setDraft] = useState(settings);
  const [modal, setModal] = useState<'settings' | 'help' | 'keyboard' | 'models' | 'gestures' | null>(null);
  const [controls, setControls] = useState<ControlPreferences>(loadControls);
  const controlsRef = useRef(controls); controlsRef.current = controls;
  const [connection, setConnection] = useState<Connection | null>(null);
  const connectionRef = useRef<Connection | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [demo, setDemo] = useState(false);
  const demoRef = useRef(false);
  const [active, setActive] = useState<Set<Button>>(new Set());
  const held = useRef(new Set<Button>());
  const [stickReset, setStickReset] = useState(0);
  const [dpadMode, setDpadMode] = useState(false);
  const axes = useRef<Record<Stick, Axes>>({L:{x:0,y:0},R:{x:0,y:0}});
  const axisTimers = useRef<Partial<Record<Stick, number>>>({});
  const lastAxisSend = useRef<Record<Stick, number>>({L:0,R:0});
  const sources = useRef(new Map<Button, Set<string>>());
  const uiRef = useRef({page, modal}); uiRef.current = {page, modal};
  const [entries, setEntries] = useState<Entry[]>([]);
  const [commands, setCommands] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [lastButton, setLastButton] = useState<Button | null>(null);
  const generation = useRef(0);
  const settingsRef = useRef(settings);
  const audioRef = useRef<AudioContext | null>(null);
  settingsRef.current = settings;
  const connected = !!connection;
  const running = connected || demo;
  const log = (text: string) => setEntries(current => [{ id: Date.now() + Math.random(), time: new Date().toLocaleTimeString('pt-BR'), text }, ...current].slice(0, 100));
  const notify = (message: string) => setToast(message);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!running) return; const t = setInterval(() => setSeconds(s => s + 1), 1000); return () => clearInterval(t); }, [running]);
  useEffect(() => { try { localStorage.setItem('arcarini-controls', JSON.stringify(controls)); } catch {} }, [controls]);
  const input = (button: Button, pressed: boolean, source = 'default') => {
    if (pressed && !supportsButton(controlsRef.current.model, button)) return;
    const owners = sources.current.get(button) || new Set<string>();
    if (pressed) owners.add(source); else owners.delete(source);
    sources.current.set(button, owners);
    pressed = owners.size > 0;
    if (pressed === held.current.has(button)) return;
    if (pressed) held.current.add(button); else held.current.delete(button);
    setActive(new Set(held.current));
    if (pressed) {
      setLastButton(button);
      if (settingsRef.current.vibration) buttonFeedback();
      if (settingsRef.current.sounds) {
        try { const context = audioRef.current ??= new AudioContext(); void context.resume(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.connect(gain); gain.connect(context.destination); oscillator.frequency.value = 420; gain.gain.setValueAtTime(0.025, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.04); oscillator.start(); oscillator.stop(context.currentTime + 0.04); } catch { /* Audio feedback is optional. */ }
      }
      setCommands(c => c + 1);
      log(`${button} · ${connectionRef.current ? 'enviado ao console' : demoRef.current ? 'teste em demonstração' : 'teste local'}`);
    }
    connectionRef.current?.send(button, pressed);
  };
  const inputRef = useRef(input); inputRef.current = input;
  const axisInput = (stick: Stick, x: number, y: number) => {
    if (controlsRef.current.model !== 'arcarini' && (x || y)) return;
    const previous = axes.current[stick];
    if (previous.x === x && previous.y === y) return;
    axes.current[stick] = {x,y};
    if (!previous.x && !previous.y && (x || y)) { setCommands(count => count + 1); log(`Analógico ${stick === 'L' ? 'esquerdo' : 'direito'} · movimento`); }
    const send = () => {
      delete axisTimers.current[stick];
      lastAxisSend.current[stick] = performance.now();
      const latest = axes.current[stick];
      connectionRef.current?.sendAxes(stick, latest.x, latest.y);
    };
    if (!x && !y) {
      clearTimeout(axisTimers.current[stick]);
      send(); // Never delay or drop the final center command.
    } else if (!axisTimers.current[stick]) {
      const delay = 34 - (performance.now() - lastAxisSend.current[stick]);
      if (delay <= 0) send();
      else axisTimers.current[stick] = window.setTimeout(send, delay);
    }
  };
  const axisInputRef = useRef(axisInput); axisInputRef.current = axisInput;
  const releaseAll = () => {
    for (const [button, owners] of sources.current) for (const source of [...owners]) inputRef.current(button, false, source);
    axisInputRef.current('L',0,0); axisInputRef.current('R',0,0);
    setStickReset(value => value + 1);
  };
  useEffect(() => onAppBackground(releaseAll), []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (uiRef.current.page !== 'Controle' || uiRef.current.modal || matchMedia('(orientation: portrait) and (max-width: 900px)').matches) return; if (e.target instanceof HTMLElement && (e.target.closest('dialog, input, textarea, select') || e.target.isContentEditable || (e.key === 'Enter' && e.target.closest('button,a')))) return; const button = keyMap[e.key] || keyMap[e.key.toLowerCase()]; if (button && !e.repeat) { e.preventDefault(); inputRef.current(button, true, `key:${e.code || e.key}`); } };
    const up = (e: KeyboardEvent) => { const button = keyMap[e.key] || keyMap[e.key.toLowerCase()]; if (button) inputRef.current(button, false, `key:${e.code || e.key}`); };
    const hidden = () => { if (document.hidden) releaseAll(); };
    const orientation = matchMedia('(orientation: portrait) and (max-width: 900px)');
    orientation.addEventListener('change', releaseAll);
    window.addEventListener('resize', releaseAll); window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', releaseAll); document.addEventListener('visibilitychange', hidden);
    return () => { orientation.removeEventListener('change', releaseAll); window.removeEventListener('resize', releaseAll); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', releaseAll); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => { releaseAll(); }, [modal, page]);
  const changeControls = (next: ControlPreferences) => { releaseAll(); setControls(normalizeControls(next)); };
  const changeGestures = (next: GestureSettings) => changeControls({...controls,gestures:next});
  const chooseModel = (model: Model) => {
    changeControls({...controls,model}); setModal(null); setPage('Controle');

  };
  const disconnect = () => { releaseAll(); generation.current++; connectionRef.current?.close(); connectionRef.current = null; setConnection(null); setConnecting(false); log('Console desconectado'); };
  const startConnection = async () => {
    if (connected) { disconnect(); return; }
    setError(''); setConnecting(true);
    const attempt = ++generation.current;
    try {
      const lost = () => { if (generation.current !== attempt) return; releaseAll(); connectionRef.current = null; setConnection(null); setConnecting(false); log('Conexão encerrada'); };
      const result = mode === 'bluetooth' ? await connectBluetooth(settings, lost) : await connectWifi(settings.url, lost);
      if (attempt !== generation.current) { result.close(); return; }
      releaseAll(); connectionRef.current = result; setConnection(result); setDemo(false); demoRef.current = false; setSeconds(0); setCommands(0); log(`Conectado a ${result.name} via ${mode === 'wifi' ? 'Wi-Fi' : 'Bluetooth'}`); setPage('Controle'); notify('Console conectado. Vamos jogar!');
    } catch (e) { if (attempt === generation.current) setError(e instanceof Error ? (e.name === 'NotFoundError' ? 'Nenhum console selecionado. Você pode tentar novamente.' : e.message) : 'Não foi possível conectar.'); }
    finally { if (attempt === generation.current) setConnecting(false); }
  };
  const toggleDemo = () => { setPage('Controle'); releaseAll(); if (connected) disconnect(); const next = !demo; setDemo(next); demoRef.current = next; setSeconds(0); setCommands(0); log(next ? 'Demonstração iniciada · nenhum console conectado' : 'Demonstração encerrada'); };
  const openSettings = () => { setDraft(settings); setModal('settings'); };
  const saveSettings = () => { if (connectionRef.current) disconnect(); setSettings(draft); try { localStorage.setItem('arcarini-settings', JSON.stringify(draft)); } catch { notify('Configuração aplicada nesta sessão. O navegador não permitiu salvar.'); } setModal(null); setError(''); notify('Preferências salvas'); };
  const controlProps = (button: Button) => ({ 'aria-label': `Botão ${button}`, 'aria-pressed': active.has(button), onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); input(button, true, `pointer:${e.pointerId}`); }, onPointerUp: (e: PointerEvent<HTMLButtonElement>) => input(button, false, `pointer:${e.pointerId}`), onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => input(button, false, `pointer:${e.pointerId}`), onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => input(button, false, `pointer:${e.pointerId}`), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ') { e.preventDefault(); input(button, true, 'space'); } }, onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ') { e.preventDefault(); input(button, false, 'space'); } } });
  const expandController = async () => {
    releaseAll();
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      if (!document.documentElement.requestFullscreen) { notify('Vire o celular para usar o controle na horizontal.'); return; }
      await document.documentElement.requestFullscreen();
      // Orientation locking is supported in some browsers only after fullscreen.
      try { await (screen.orientation as ScreenOrientation & {lock?: (orientation: string) => Promise<void>}).lock?.('landscape'); } catch {}
    } catch { notify('Vire o celular para usar o controle na horizontal.'); }
  };
  const time = `${Math.floor(seconds / 60).toString().padStart(2,'0')}:${(seconds % 60).toString().padStart(2,'0')}`;

  const connectionPanel = <section className="panel connection-panel"><div className="panel-heading"><h2>Seu console</h2><span className={'connection-dot ' + (connected ? 'online' : '')}/></div><p className="muted panel-description">Uma conexão. Infinitas partidas.</p><div className="transport-tabs" role="tablist" aria-label="Tipo de conexão"><button role="tab" aria-selected={mode === 'bluetooth'} disabled={connecting || connected} onClick={() => { setMode('bluetooth'); setError(''); }}><Bluetooth size={16}/>Bluetooth</button><button role="tab" aria-selected={mode === 'wifi'} disabled={connecting || connected} onClick={() => { setMode('wifi'); setError(''); }}><Wifi size={16}/>Wi-Fi</button></div><h3 className="console-name">{connected ? connection.name : 'Pronto para jogar?'}</h3><p className="console-caption">{connected ? 'Seu controle está conectado ao console.' : mode === 'bluetooth' ? 'Aproxime seu console e conecte-se.' : 'Conecte os dispositivos à mesma rede.'}</p>{mode === 'wifi' && !connected && <label className="connection-field">Endereço do console<input aria-label="Endereço do console" value={settings.url} onChange={e => setSettings({...settings, url:e.target.value})} placeholder="ws://192.168.4.1:81" disabled={connecting}/></label>}{mode === 'bluetooth' && !connected && <button className="text-button configure" onClick={openSettings}><Settings2 size={13}/>Configurar Bluetooth BLE<ChevronRight size={13}/></button>}{error && <p className="error" role="alert">{error}</p>}<button className={'primary connect-button ' + (connected ? 'disconnect-button' : '')} disabled={connecting} onClick={() => void startConnection()}>{connecting ? <LoaderCircle size={17} className="spin"/> : connected ? <Unplug size={17}/> : <Link2 size={17}/>} {connecting ? 'Conectando…' : connected ? 'Desconectar console' : 'Conectar console'}</button><div className="connection-safety"><ShieldCheck size={13}/><span>{connected ? 'Conexão ativa' : 'Você escolhe com quem se conectar'}</span></div><div className="demo-invite"><span>Ainda sem o console?</span><button onClick={toggleDemo}>{demo ? 'Sair da demonstração' : 'Experimentar controle'}<ArrowUpRight size={13}/></button></div></section>;

  return <div className={`app play-app model-${controls.model}`}>
    <header className="play-toolbar">
      <a className="brand-link" href="#" aria-label="Arcarini início" onClick={e => { e.preventDefault(); setPage('Controle'); }}><Logo/></a>
      <span className={'session-badge ' + (connected ? 'live' : demo ? 'demo' : '')}><span/>{connected ? 'Console conectado' : demo ? 'Modo demonstração' : 'Console desconectado'}</span>
      <nav className="play-tools" aria-label="Opções do controle">
        <button className="icon-button models-button" aria-label="Modelo de controle" title={`Modelo: ${models[controls.model].name}`} onClick={() => setModal('models')}><Gamepad2 size={20}/></button>
        <button className={'icon-button gestures-button ' + (controls.gestures.enabled ? 'enabled' : '')} aria-label="Configurar gestos" title="Gestos na tela" onClick={() => setModal('gestures')}><Hand size={19}/></button>
        {controls.model === 'arcarini' && !controls.gestures.enabled && <button className="icon-button input-mode-toggle" role="switch" aria-label="Usar direcional" aria-checked={dpadMode} title={dpadMode ? 'Trocar para analógico esquerdo' : 'Trocar para direcional'} onClick={() => { releaseAll(); setDpadMode(value => !value); }}><CircleDot size={19}/></button>}
        <button className="toolbar-connect" aria-label="Conexão" onClick={() => setPage('Dispositivos')}>{connected ? <Link2 size={19}/> : <Bluetooth size={19}/>}<span>{connected ? 'Conectado' : 'Conectar'}</span></button>
        <button className="icon-button" aria-label="Atividade" title="Atividade" onClick={() => setPage('Atividade')}><History size={19}/></button>
        <button className="icon-button" aria-label="Usar teclado" title="Atalhos do teclado" onClick={() => setModal('keyboard')}><Keyboard size={19}/></button>
        <button className="icon-button" aria-label="Configurações" title="Configurações" onClick={() => setPage('Configurações')}><Settings2 size={19}/></button>
        <button className="icon-button" aria-label="Expandir controle" title="Tela cheia" onClick={() => void expandController()}><Maximize2 size={19}/></button>
      </nav>
    </header>
    <main className="play-stage" aria-label="Controle horizontal">
      <div className="orientation-gate"><RotateCw size={46}/><h1>Gire o celular para jogar.</h1><p>Na horizontal, os botões ficam maiores<br/>e cada mão tem seu espaço.</p><button className="secondary" onClick={() => setPage('Dispositivos')}><Link2 size={17}/>Conectar console</button></div>
      <div className={`gamepad ${dpadMode ? 'dpad-mode' : 'analog-mode'} ${controls.gestures.enabled ? 'gestures-enabled' : ''}`} aria-label="Botões do controle">
        {controls.model === 'arcarini' && <><AnalogStick stick="L" reset={stickReset} onChange={axisInput}/><AnalogStick stick="R" reset={stickReset} onChange={axisInput}/></>}
        {controls.gestures.enabled && <GesturePad config={controls.gestures} reset={stickReset} onInput={input}/>}
        {controls.model !== 'nes' && <div className="shoulders shoulder-left">{controls.model === 'arcarini' && <button {...controlProps('L2')} className="trigger">L2</button>}<button {...controlProps('L1')} className="bumper">{controls.model === 'snes' ? 'L' : 'L1'}</button></div>}
        {controls.model !== 'nes' && <div className="shoulders shoulder-right"><button {...controlProps('R1')} className="bumper">{controls.model === 'snes' ? 'R' : 'R1'}</button>{controls.model === 'arcarini' && <button {...controlProps('R2')} className="trigger">R2</button>}</div>}
        <div className="dpad"><button className="dpad-up" {...controlProps('UP')}><ArrowUp/></button><button className="dpad-left" {...controlProps('LEFT')}><ArrowLeft/></button><button className="dpad-right" {...controlProps('RIGHT')}><ArrowRight/></button><button className="dpad-down" {...controlProps('DOWN')}><ArrowDown/></button></div>
        <div className="face-buttons">{((controls.model === 'nes' ? ['B','A'] : ['Y','X','B','A']) as Button[]).map(button => <button key={button} className={'face face-' + button.toLowerCase()} {...controlProps(button)}>{button}</button>)}</div>
        <div className="middle-controls"><button className="menu-button select-button" {...controlProps('SELECT')}><span>SELECT</span></button><button className="menu-button start-button" {...controlProps('START')}><span>START</span><span aria-hidden="true">▷</span></button><span className="input-state" aria-live="polite">{active.size ? [...active].join(' + ') : lastButton ? `Última entrada: ${lastButton}` : 'PLAYER 01'}</span></div>
      </div>
    </main>
    {page === 'Dispositivos' && <Modal title="Conectar ao console" close={() => setPage('Controle')}>{connectionPanel}</Modal>}
    {page === 'Atividade' && <Modal title="Atividade" close={() => setPage('Controle')}><p className="modal-description">{commands} entradas · Sessão {time}</p><div className="panel-heading"><h2>Histórico <span className="count-badge">{entries.length}</span></h2><button className="secondary" disabled={!entries.length} onClick={() => setEntries([])}>Limpar histórico</button></div>{entries.length ? <div className="activity-list">{entries.map(entry => <div key={entry.id}><span className="activity-icon"><Command size={16}/></span><span>{entry.text}</span><time>{entry.time}</time></div>)}</div> : <div className="empty-state"><History size={30}/><p>Os comandos aparecerão aqui quando você jogar.</p></div>}</Modal>}
    {page === 'Configurações' && <Modal title="Configurações" close={() => setPage('Controle')}><div className="settings-row"><span className="metric-icon purple"><Gamepad2 size={22}/></span><div><h3>Modelo de controle</h3><p>{models[controls.model].name}</p></div><button className="secondary" onClick={() => setModal('models')}>Escolher<ChevronRight size={16}/></button></div><div className="settings-row"><span className="metric-icon purple"><Hand size={22}/></span><div><h3>Gestos na tela</h3><p>{controls.gestures.enabled ? 'Ativos' : 'Desativados'} · Toques e deslizes configuráveis.</p></div><button className="secondary" onClick={() => setModal('gestures')}>Ajustar<ChevronRight size={16}/></button></div><div className="settings-row"><span className="metric-icon purple"><Bluetooth size={22}/></span><div><h3>Conexão com o console</h3><p>Wi-Fi e identificadores Bluetooth BLE.</p></div><button className="secondary" onClick={openSettings}>Configurar<ChevronRight size={16}/></button></div>{([{key:'vibration' as const, icon:Radio, title:'Resposta tátil', text:'Vibração ao tocar nos botões.'},{key:'sounds' as const, icon:Volume2, title:'Sons dos botões', text:'Feedback sonoro para suas ações.'}]).map(({key,icon:Icon,title,text}) => <div className="settings-row" key={key}><span className="metric-icon purple"><Icon size={22}/></span><div><h3>{title}</h3><p>{text}</p></div><button role="switch" aria-checked={settings[key]} aria-label={title} className="toggle" onClick={() => { const next = {...settings,[key]:!settings[key]}; setSettings(next); try { localStorage.setItem('arcarini-settings',JSON.stringify(next)); } catch {} }}><span/></button></div>)}<div className="settings-row"><span className="metric-icon purple"><CircleHelp size={22}/></span><div><h3>Primeira partida?</h3><p>Veja como conectar seu console.</p></div><button className="secondary" onClick={() => setModal('help')}>Ajuda<ArrowUpRight size={16}/></button></div><div className="settings-shortcuts"><button className="secondary" onClick={() => {setPage('Controle');setModal('keyboard');}}><Keyboard size={16}/>Atalhos</button><button className="secondary" onClick={() => setPage('Atividade')}><History size={16}/>Histórico</button><button className="secondary" onClick={() => {setPage('Controle');void expandController();}}><Maximize2 size={16}/>Tela cheia</button></div></Modal>}
    {modal === 'models' && <Modal title="Escolha seu controle" close={() => setModal(null)} wide><p className="modal-description">Escolha o conjunto de botões para a sua partida. Sua escolha fica salva neste dispositivo.</p><div className="model-grid">{(Object.keys(models) as Model[]).map(model => <button key={model} className={`model-card preview-${model}`} aria-pressed={controls.model === model} onClick={() => chooseModel(model)} aria-label={`Usar ${models[model].name}`}><span className="model-preview" aria-hidden="true"><i className="preview-cross"/><span className="preview-menus"><i/><i/></span><span className="preview-buttons"><i/><i/>{model !== 'nes' && <><i/><i/></>}</span>{model === 'arcarini' && <span className="preview-sticks"><i/><i/></span>}</span><strong>{models[model].name}</strong><span>{models[model].description}</span><small>{controls.model === model ? '✓ SELECIONADO' : 'SELECIONAR'}</small></button>)}</div></Modal>}
    {modal === 'gestures' && <Modal title="Gestos na tela" close={() => setModal(null)}><div className="settings-row"><div><h3>Ativar gestos na tela</h3><p>Use uma área de deslize no lugar do direcional e dos analógicos. Os botões de ação continuam disponíveis.</p></div><button className="toggle" role="switch" aria-label="Ativar gestos na tela" aria-checked={controls.gestures.enabled} onClick={() => changeGestures({...controls.gestures,enabled:!controls.gestures.enabled})}><span/></button></div><p className="modal-description">Deslize e mantenha o dedo para continuar a ação; solte para parar. Toques rápidos acionam o botão por um instante, e toques longos mantêm o botão pressionado.</p><div className="gesture-mappings">{(Object.keys(gestureNames) as Gesture[]).map(gesture => <label key={gesture}>{gestureNames[gesture]}<select aria-label={gestureNames[gesture]} value={controls.gestures.mappings[gesture]} onChange={event => changeGestures({...controls.gestures,mappings:{...controls.gestures.mappings,[gesture]:event.target.value as GestureAction}})}>{(['NONE',...models[controls.model].buttons] as GestureAction[]).map(button => <option key={button} value={button}>{buttonName(button)}</option>)}</select></label>)}</div><label className="range-label">Distância do gesto <strong>{controls.gestures.distance} px</strong><input aria-label="Distância do gesto" type="range" min="20" max="100" step="5" value={controls.gestures.distance} onChange={event => changeGestures({...controls.gestures,distance:Number(event.target.value)})}/></label><label className="range-label">Tempo do toque longo <strong>{controls.gestures.holdDelay} ms</strong><input aria-label="Tempo do toque longo" type="range" min="250" max="800" step="50" value={controls.gestures.holdDelay} onChange={event => changeGestures({...controls.gestures,holdDelay:Number(event.target.value)})}/></label><div className="modal-actions"><button className="secondary" onClick={() => changeGestures({...defaultGestures,enabled:controls.gestures.enabled})}>Restaurar padrões</button><button className="primary" onClick={() => {setModal(null);setPage('Controle');}}>Pronto<Check size={16}/></button></div></Modal>}
  {modal === 'settings' && <Modal title="Configurar seu console" close={() => setModal(null)}><p className="modal-description">Use os dados de conexão definidos no firmware do console.</p><form onSubmit={e => { e.preventDefault(); saveSettings(); }}><label className="form-label">Endereço WebSocket (Wi-Fi)<input required type="url" value={draft.url} onChange={e => setDraft({...draft,url:e.target.value})} placeholder="ws://192.168.4.1:81"/></label><p className="field-hint">{isNative() ? 'Use ws:// para consoles na rede local ou wss:// para conexões com TLS.' : 'Na versão HTTPS do app, use wss://. Para ws://, execute localmente.'}</p><label className="form-label">UUID do serviço Bluetooth<input value={draft.service} onChange={e => setDraft({...draft,service:e.target.value.trim()})} placeholder="Ex.: 0000ffe0-0000-1000-8000-00805f9b34fb"/></label><label className="form-label">UUID da característica de escrita<input value={draft.characteristic} onChange={e => setDraft({...draft,characteristic:e.target.value.trim()})} placeholder="Ex.: 0000ffe1-0000-1000-8000-00805f9b34fb"/></label><p className="field-hint">{isNative() ? 'Autorize o acesso ao Bluetooth quando solicitado. Esta versão usa Bluetooth BLE; o console deve anunciar o serviço configurado.' : 'Bluetooth BLE requer um navegador compatível e HTTPS ou localhost. No app Android/iOS, a conexão usa o Bluetooth nativo.'}</p><div className="modal-actions"><button className="secondary" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="primary" type="submit"><Check size={16}/>Salvar configurações</button></div></form></Modal>}
  {modal === 'keyboard' && <Modal title="Todo o controle no teclado" close={() => setModal(null)}><p className="modal-description">Mantenha o controle aberto e use estas teclas. Você pode combinar movimentos e ações.</p><div className="shortcut-list">{[['Direcional','↑ ↓ ← → ou W A S D'],['Analógicos','Foque L ou R e use ↑ ↓ ← →'],['Centralizar analógico','Soltar o toque ou Home'],['A / B / X / Y','K / L / J / I'],['L1 / R1','Q / E'],['L2 / R2','1 / 3'],['Start','Enter'],['Select','Shift']].map(([label,keys]) => <div key={label}><span>{label}</span><kbd>{keys}</kbd></div>)}</div><div className="modal-actions"><button className="primary" onClick={() => setModal(null)}>Vamos jogar<ArrowRight size={16}/></button></div></Modal>}
  {modal === 'help' && <Modal title="Sua primeira partida" close={() => setModal(null)}><div className="help-steps"><div><b>01</b><section><h3>Prepare o console</h3><p>Ligue o console e ative o Bluetooth BLE ou conecte-o à mesma rede Wi-Fi do seu dispositivo.</p></section></div><div><b>02</b><section><h3>Faça a conexão</h3><p>Configure os dados do firmware, escolha Bluetooth ou Wi-Fi e selecione “Conectar console”.</p></section></div><div><b>03</b><section><h3>Aperte o play</h3><p>Arraste os analógicos L e R e use os botões de ação. Você pode combinar os dois analógicos com os botões. Para experimentar sem hardware, ative a demonstração.</p></section></div></div><p className="help-note">Esta é a primeira versão do arcarini. O console precisa implementar o protocolo de comandos descrito no README do projeto.</p><div className="modal-actions"><button className="primary" onClick={() => setModal(null)}>Entendi<Check size={16}/></button></div></Modal>}
  {toast && <div className="toast" role="status"><Check size={18}/>{toast}<button onClick={() => setToast('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
  </div>;
}

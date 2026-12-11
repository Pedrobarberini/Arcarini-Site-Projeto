import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { stickPosition } from './protocol';
import type { Axes, Stick } from './protocol';

type Props = { stick: Stick; reset: number; onChange: (stick: Stick, x: number, y: number) => void };
const neutral = { x: 0, y: 0 };
export default function AnalogStick({ stick, reset, onChange }: Props) {
  const [position, setPosition] = useState<Axes>(neutral);
  const pointer = useRef<number | null>(null);
  const keys = useRef(new Set<string>());
  const changeRef = useRef(onChange); changeRef.current = onChange;
  const update = (value: Axes) => { setPosition(value); changeRef.current(stick, value.x, value.y); };
  const center = () => { pointer.current = null; keys.current.clear(); update(neutral); };
  useEffect(() => { pointer.current = null; keys.current.clear(); setPosition(neutral); }, [reset]);
  useEffect(() => () => changeRef.current(stick, 0, 0), [stick]);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    const box = event.currentTarget.getBoundingClientRect();
    update(stickPosition(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2, box.width * 0.26));
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>, pressed: boolean) => {
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','Escape'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.key === 'Home' || event.key === 'Escape') { center(); return; }
    if (pressed) keys.current.add(event.key); else keys.current.delete(event.key);
    update(stickPosition(Number(keys.current.has('ArrowRight')) - Number(keys.current.has('ArrowLeft')), Number(keys.current.has('ArrowDown')) - Number(keys.current.has('ArrowUp')), 1));
  };
  return <div className={`analog-stick stick-${stick.toLowerCase()}`} role="group" aria-label={`Analógico ${stick === 'L' ? 'esquerdo' : 'direito'}`} aria-roledescription="controle analógico" tabIndex={0} data-x={position.x} data-y={position.y}
    title="Arraste para mover. No teclado, foque o analógico e use as setas; Home retorna ao centro."
    onPointerDown={event => { if (event.button !== 0 || pointer.current !== null) return; event.preventDefault(); pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
    onPointerMove={move}
    onPointerUp={event => { if (pointer.current === event.pointerId) center(); }}
    onPointerCancel={event => { if (pointer.current === event.pointerId) center(); }}
    onLostPointerCapture={event => { if (pointer.current === event.pointerId) center(); }}
    onKeyDown={event => keyboard(event, true)} onKeyUp={event => keyboard(event, false)} onBlur={center}>
    <span className="stick-track" aria-hidden="true"/>
    <span className="stick-thumb" aria-hidden="true" style={{ transform: `translate(${position.x * 0.52}%, ${position.y * 0.52}%)` }}>{stick}</span>
    <span className="sr-only">Arraste para mover. Use as setas quando em foco; Home retorna ao centro.</span>
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { Hand } from 'lucide-react';
import { buttonName, dragGesture } from './control-preferences';
import type { Gesture, GestureAction, GestureSettings } from './control-preferences';
import type { Button } from './protocol';

type Props = { config: GestureSettings; reset: number; onInput: (button: Button, pressed: boolean, source: string) => void };
type Touch = { id:number; x:number; y:number; started:number; gesture:Gesture | null; button:GestureAction; source:string; moved:boolean; holdFired:boolean; timer?:number };
export default function GesturePad({ config, reset, onInput }: Props) {
  const touch = useRef<Touch | null>(null);
  const pulse = useRef(new Map<string,{button:Button;timer:number}>());
  const sequence = useRef(0);
  const callbacks = useRef({config,onInput}); callbacks.current = {config,onInput};
  const [feedback,setFeedback] = useState('');
  const release = () => {
    const current=touch.current;
    if (!current) return;
    clearTimeout(current.timer);
    if(current.button !== 'NONE') callbacks.current.onInput(current.button,false,current.source);
    current.button='NONE';
  };
  const clearPulses = () => {
    for(const [source,item] of pulse.current) {clearTimeout(item.timer);callbacks.current.onInput(item.button,false,source);}
    pulse.current.clear();
  };
  const cancel = () => {
    release(); touch.current=null; clearPulses(); setFeedback('');
  };
  const activate = (gesture:Gesture) => {
    const current=touch.current;if(!current)return;
    const action=callbacks.current.config.mappings[gesture];
    if(current.gesture === gesture && current.button === action)return;
    release();current.gesture=gesture;current.button=action;
    if(action !== 'NONE')callbacks.current.onInput(action,true,current.source);
    setFeedback(action === 'NONE' ? 'Sem ação' : buttonName(action));
  };
  useEffect(() => {cancel();},[reset,config]);
  useEffect(() => () => {cancel();},[]);
  return <div className="gesture-pad" role="region" aria-label="Área de gestos" tabIndex={0}
    onPointerDown={event=>{
      if(event.button !== 0 || touch.current)return;
      event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
      // Give rapid taps distinct down/up edges instead of merging their pulses.
      clearPulses(); setFeedback('');
      const current:Touch={id:event.pointerId,x:event.clientX,y:event.clientY,started:performance.now(),gesture:null,button:'NONE',source:`gesture:${++sequence.current}`,moved:false,holdFired:false};
      touch.current=current;
      current.timer=window.setTimeout(()=>{if(touch.current===current&&!current.moved){current.holdFired=true;activate('hold');}},config.holdDelay);
    }}
    onPointerMove={event=>{
      const current=touch.current;if(!current||current.id!==event.pointerId)return;
      const gesture=dragGesture(event.clientX-current.x,event.clientY-current.y,callbacks.current.config.distance);
      if(gesture){current.moved=true;clearTimeout(current.timer);activate(gesture);}
      else if(current.moved){release();current.gesture=null;setFeedback('');}
    }}
    onPointerUp={event=>{
      const current=touch.current;if(!current||current.id!==event.pointerId)return;
      const shouldTap=!current.moved&&!current.holdFired&&performance.now()-current.started<callbacks.current.config.holdDelay;
      release();touch.current=null;
      const action=callbacks.current.config.mappings.tap;
      if(shouldTap&&action!=='NONE'){
        const source=`gesture-tap:${++sequence.current}`;
        callbacks.current.onInput(action,true,source);setFeedback(buttonName(action));
        const timer=window.setTimeout(()=>{callbacks.current.onInput(action,false,source);pulse.current.delete(source);setFeedback('');},100);
        pulse.current.set(source,{button:action,timer});
      }else setFeedback('');
    }}
    onPointerCancel={event=>{if(touch.current?.id===event.pointerId)cancel();}}
    onLostPointerCapture={event=>{if(touch.current?.id===event.pointerId)cancel();}}
    onBlur={cancel}>
    <span className="gesture-arrow gesture-arrow-up" aria-hidden="true">↑</span><span className="gesture-arrow gesture-arrow-down" aria-hidden="true">↓</span><span className="gesture-arrow gesture-arrow-left" aria-hidden="true">←</span><span className="gesture-arrow gesture-arrow-right" aria-hidden="true">→</span>
    <Hand size={30} aria-hidden="true"/><strong>{feedback || 'Deslize para jogar'}</strong>
    <span>Toque: {buttonName(config.mappings.tap)} · Segure: {buttonName(config.mappings.hold)}</span>
    <small>Mantenha o dedo após deslizar para continuar a ação. Solte para parar.</small>
  </div>;
}

import { useEffect, useId, useRef, useState } from 'react';
import { duration } from './duration';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { Help } from './Tip';
import { hexToHsv, hsvToHex, type HSV } from './colorEngine';

export const EASE=[.23,1,.32,1] as const;
const Arrow=motion.create(ChevronDown);
/** The arrow of something that opens. It points up while that is open. */
export const Chevron=({open,size=16}:{open:boolean;size?:number})=><Arrow size={size} aria-hidden="true" initial={false} animate={{rotate:open?180:0}} transition={{duration:.22,ease:EASE}}/>;
/** An on and off switch: a native checkbox, with the knob drawn on top. */
export const Switch=({checked,...rest}:{checked:boolean}&Pick<React.ComponentProps<'input'>,'onChange'|'aria-label'>)=><span className="switch"><input type="checkbox" role="switch" checked={checked} {...rest}/><motion.i aria-hidden="true" initial={false} animate={{x:checked?16:0}} transition={{type:'spring',duration:.3,bounce:.15}}/></span>;

const pop={initial:{opacity:0,y:-6,scale:.98},animate:{opacity:1,y:0,scale:1},exit:{opacity:0,y:-4,scale:.98},transition:{duration:.16,ease:EASE}} as const;

function usePopup(){
  const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open)return;
    const away=(e:Event)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};
    document.addEventListener('pointerdown',away);document.addEventListener('focusin',away);
    return()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('focusin',away)};
  },[open]);
  return {open,setOpen,root};
}

/** Select-only combobox. Focus stays on the button; the active option is announced through aria-activedescendant. */
export function Select<T extends string|number>({label,value,options,onChange,disabled,hint,help}:{label:string;value:T;options:readonly{value:T;label:string}[];onChange:(v:T)=>void;disabled?:boolean;hint?:string;help?:string}){
  const id=useId(),{open,setOpen,root}=usePopup(),[active,setActive]=useState(0),typed=useRef({text:'',at:0});
  const chosen=options.findIndex(o=>o.value===value);
  const show=(i=chosen)=>{setActive(Math.max(0,i));setOpen(true)};
  const pick=(i:number)=>{onChange(options[i].value);setOpen(false)};
  useEffect(()=>{if(open)document.getElementById(`${id}-${active}`)?.scrollIntoView({block:'nearest'})},[open,active,id]);
  const onKey=(e:React.KeyboardEvent)=>{
    const last=options.length-1,moves:Record<string,number>={ArrowDown:Math.min(last,active+1),ArrowUp:Math.max(0,active-1),Home:0,End:last};
    if(e.key in moves){e.preventDefault();if(open)setActive(moves[e.key]);else show(e.key==='Home'||e.key==='End'?moves[e.key]:chosen)}
    else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(open)pick(active);else show()}
    else if(e.key==='Escape'&&open){e.preventDefault();setOpen(false)}
    else if(e.key==='Tab'&&open)pick(active);
    else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      const t=typed.current;t.text=(e.timeStamp-t.at<600?t.text:'')+e.key.toLowerCase();t.at=e.timeStamp;
      const hit=options.findIndex(o=>o.label.toLowerCase().startsWith(t.text));if(hit>=0)show(hit);
    }
  };
  return <div className="field" ref={root}><span className="field-label"><span id={`${id}-label`}>{label}</span>{help&&<Help about={label}>{help}</Help>}</span>
    <div className="popup-anchor" data-tip={hint}>
      <button type="button" className="input select" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-labelledby={`${id}-label ${id}-value`} aria-activedescendant={open?`${id}-${active}`:undefined} disabled={disabled} onClick={()=>open?setOpen(false):show()} onKeyDown={onKey}><span id={`${id}-value`}>{options[chosen]?.label}</span><Chevron open={open}/></button>
      <AnimatePresence>{open&&<motion.ul {...pop} className="popup options" role="listbox" id={`${id}-list`} aria-labelledby={`${id}-label`}>{options.map((o,i)=><li key={o.value} id={`${id}-${i}`} role="option" aria-selected={i===chosen} data-active={i===active||undefined} onPointerMove={()=>setActive(i)} onPointerDown={e=>e.preventDefault()} onClick={()=>pick(i)}>{o.label}{i===chosen&&<Check size={15} aria-hidden="true"/>}</li>)}</motion.ul>}</AnimatePresence>
    </div></div>;
}

/** One choice out of a few. The third part of an option says what it does. */
export function Tabs<T extends string>({id,label,options,value,onChange,icon}:{id:string;label:string;options:readonly (readonly [T,string,string?])[];value:T;onChange:(v:T)=>void;icon?:(v:T)=>React.ReactNode}){
  return <div className="segmented" role="group" aria-label={label}>{options.map(([key,text,about])=><button type="button" key={key} aria-pressed={key===value} data-tip={about} onClick={()=>onChange(key)}>{key===value&&<motion.span className="segment-mark" layoutId={id} transition={{type:'spring',duration:.5,bounce:.12}}/>}<span>{icon?.(key)}{text}</span></button>)}</div>;
}

/** Swatch button that opens a saturation/brightness pad with a hue slider. */
export function ColourPicker({value,onChange,label='Pick base colour'}:{value:string;onChange:(hex:string)=>void;label?:string}){
  const {open,setOpen,root}=usePopup(),[hsv,setHsv]=useState<HSV>(()=>hexToHsv(value)),button=useRef<HTMLButtonElement>(null);
  // Greys carry no hue, so keep the local one unless the colour was changed elsewhere.
  useEffect(()=>{setHsv(p=>hsvToHex(p)===value?p:hexToHsv(value))},[value]);
  const set=(next:HSV)=>{setHsv(next);onChange(hsvToHex(next))};
  const clamp=(v:number)=>Math.min(1,Math.max(0,v));
  const drag=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(e.type==='pointerdown')e.currentTarget.setPointerCapture(e.pointerId);else if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=e.currentTarget.getBoundingClientRect();set({h:hsv.h,s:clamp((e.clientX-r.left)/r.width),v:clamp(1-(e.clientY-r.top)/r.height)});
  };
  const nudge=(e:React.KeyboardEvent)=>{
    const step=e.shiftKey?.1:.01,by={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];
    if(by){e.preventDefault();set({h:hsv.h,s:clamp(hsv.s+by[0]),v:clamp(hsv.v+by[1])})}
  };
  return <div className="picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&open){setOpen(false);button.current?.focus()}}}>
    <button type="button" ref={button} className="picker-button" style={{background:value}} aria-label={`${label}, ${value}`} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(!open)}/>
    <AnimatePresence>{open&&<motion.div {...pop} className="popup picker-panel" role="dialog" aria-label={label}>
      <div className="picker-pad" role="slider" tabIndex={0} aria-label="Saturation and brightness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.s*100)} aria-valuetext={`Saturation ${Math.round(hsv.s*100)}%, brightness ${Math.round(hsv.v*100)}%`} style={{backgroundColor:hsvToHex({h:hsv.h,s:1,v:1})}} onPointerDown={drag} onPointerMove={drag} onKeyDown={nudge}><span style={{left:`${hsv.s*100}%`,top:`${(1-hsv.v)*100}%`,background:value}}/></div>
      <input className="picker-hue" type="range" min={0} max={359} value={Math.round(hsv.h)} aria-label="Hue" onChange={e=>set({...hsv,h:Number(e.target.value)})}/>
    </motion.div>}</AnimatePresence>
  </div>;
}

/** Shown while the server works. It cannot say how far it is, so this only counts the time. */
export function Loader({title,colours=[]}:{title:string;colours?:readonly string[]}){
  const [seconds,setSeconds]=useState(0),still=useReducedMotion();
  useEffect(()=>{const start=Date.now(),timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer)},[]);
  return <div className="loader"><div className="loader-paint" aria-hidden="true">{(colours.length?colours:['var(--primary)','var(--primary)','var(--primary)']).slice(0,4).map((c,i)=><i key={i}>{still?<b style={{background:c}}/>:<motion.b style={{background:c}} initial={{scaleY:0}} animate={{scaleY:[0,1,1,1],opacity:[1,1,1,0]}} transition={{duration:2.4,times:[0,.45,.7,.95],ease:EASE,delay:i*.18,repeat:Infinity}}/>}</i>)}</div>
    <p role="status"><strong>{title}</strong>{seconds>=8&&<> Large sites can take up to 30 seconds.</>}</p><span className="mono" aria-hidden="true">{duration(seconds)}</span></div>;
}

/** Opens by growing to its content. Closed content is gone, so it cannot be tabbed into. */
export function Fold({open,id,children}:{open:boolean;id:string;children:React.ReactNode}){
  const still=useReducedMotion();
  return <AnimatePresence initial={false}>{open&&<motion.div className="fold" id={id} initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1,transition:{duration:still?0:.22,ease:EASE}}} exit={{height:0,opacity:0,transition:{duration:still?0:.18,ease:EASE}}}>{children}</motion.div>}</AnimatePresence>;
}
/** A line of text that opens to show more. */
export function Collapsible({label,className='',children}:{label:React.ReactNode;className?:string;children:React.ReactNode}){
  const id=useId(),[open,setOpen]=useState(false);
  return <div className={`collapsible ${className}`}><button type="button" className="fold-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>{label}<Chevron open={open}/></button><Fold open={open} id={id}>{children}</Fold></div>;
}

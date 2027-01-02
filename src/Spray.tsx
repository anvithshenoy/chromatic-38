import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { Blend, Eraser, ImageDown, Redo2, SendToBack, SprayCan as CanIcon, Undo2, Volume2, VolumeX, X } from 'lucide-react';
import type { Draw } from './CanModel';
import { addLayer, addSpot, beginStroke, coverScreen, lift, runDrips, redoStroke, spray, spraySpots, undoStroke, wipe, type Nozzle } from './paint';
import Guard from './Guard';
import { hiss, rattle } from './sound';
import { saveWall } from './wall';
import { inkOn, type Swatch } from './colorEngine';

const CanModel=lazy(()=>import('./CanModel'));
const NOZZLES=[{size:.5,label:'Fine'},{size:1,label:'Medium'},{size:2,label:'Wide'},{size:1,label:'Splatter',splatter:true}];
const TARGET={x:40,y:84},CENTRE={x:138,y:205}; // where the pointer and the dock hold the 320px can canvas
export type Tool={x:number;y:number;down:boolean};
/** Sent to an element marked `data-sprayable`, which takes the colour itself instead of being painted over. */
export type SprayEvent=CustomEvent<{hex:string;x:number;y:number}>;

/** A paintable surface: fills its positioned parent. */
export function PaintLayer(){
  const over=useRef<HTMLCanvasElement>(null),under=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const gone=[under,over].map(c=>addLayer(c.current!));return()=>gone.forEach(f=>f())},[]);
  return <><canvas className="paint-layer" data-under="" ref={under} aria-hidden="true"/><canvas className="paint-layer" ref={over} aria-hidden="true"/></>;
}

/** How far the home indicator pushes the docked can up. */
const dockLift=()=>{const dock=document.querySelector('.spray-dock');return dock?Math.max(0,parseFloat(getComputedStyle(dock).bottom)-16):0};
/** Whether the site is in graffiti mode. */
export const Graffiti=createContext(false);
/** A place the can sprays as it scrolls into view, behind its parent's content. The parent must be positioned and isolated. */
export function Sprayed({colour,index,frame=false}:{colour:string;index:number;frame?:boolean}){
  const on=useContext(Graffiti),box=useRef<HTMLSpanElement>(null),canvas=useRef<HTMLCanvasElement>(null),spot=useRef<ReturnType<typeof addSpot>|null>(null),instant=!!useReducedMotion();
  useEffect(()=>{if(!on)return;const s=spot.current=addSpot(box.current!,canvas.current!,{index,colour,frame,instant});return()=>{s.remove();spot.current=null}},[on,frame,instant]);
  useEffect(()=>spot.current?.recolour(colour,index),[colour,index]);
  return on?<span className="sprayed" ref={box} aria-hidden="true"><canvas ref={canvas}/></span>:null;
}

/** Text on sprayed paint. It takes a readable ink once the paint is there. */
export function Tag({children,colour,index}:{children:string;colour:string;index:number}){
  return <span className="tag" style={{'--ink':inkOn(colour)} as React.CSSProperties}>{children}<Sprayed colour={colour} index={index}/></span>;
}

/** The can that follows you down the page. Docked in the corner until picked up; then it is the pointer. */
export default function Spray({palette,held,onHold,hidden,tool}:{palette:Swatch[];held:number|null;onHold:(index:number|null)=>void;hidden:boolean;tool:RefObject<Tool>}){
  const still=!!useReducedMotion(),[scrolled,setScrolled]=useState<number|null>(null),index=(held??scrolled??0)%palette.length,swatch=palette[index];
  const [coat,setCoat]=useState<Swatch|null>(null); // the theme's own paint, in the can from the first stroke over the window until it is back in its dock
  const graffiti=useContext(Graffiti),[early,setEarly]=useState(false); // over the hero the can loads just after the hero has
  const carrier=useRef<HTMLDivElement>(null),draw=useRef<Draw|null>(null),[tip,setTip]=useState(1),[blend,setBlend]=useState(false),[under,setUnder]=useState(false),nozzle:Nozzle={...NOZZLES[tip],blend,under},[sound,setSound]=useState(false);
  const now=useRef({held:false,hex:swatch.hex,still,nozzle,sound});now.current={held:held!==null,hex:swatch.hex,still,nozzle,sound};
  const state=useRef({spot:{x:0,y:0},born:0,loud:false,frame:0,last:0,x:-1,y:0,grip:0,lean:0,working:0,coat:false});

  const tick=useCallback((time:number)=>{
    const s=state.current,t=tool.current!,{held,hex,still,nozzle,sound}=now.current,seconds=s.last?Math.min(.05,(time-s.last)/1000):.016;s.frame=0;s.last=time;
    s.born||=time;
    const ready=!!draw.current||time-s.born>5000,out=!held&&!still,cover=coverScreen(time),place=!cover&&ready?spraySpots(seconds,out&&draw.current?s:null):null,spot=cover??place,on=out&&!!spot?.on;
    if(spot&&out){s.working=time+260;s.spot=spot;if(place)setScrolled(place.index)}
    if(cover&&out&&!s.coat){s.coat=true;setCoat({role:inkOn(cover.colour)==='#FFFFFF'?'Dark':'Light',hex:cover.colour})}
    const working=out&&time<s.working,up=held||working;
    const goal=held?t:working?s.spot:{x:innerWidth-52,y:innerHeight-62-dockLift()};
    if(s.x<0)Object.assign(s,{x:goal.x,y:goal.y});
    const follow=still?1:1-Math.exp(-seconds*(held?26:cover?60:working?(on?30:11):7)),dx=(goal.x-s.x)*follow;
    s.x+=dx;s.y+=(goal.y-s.y)*follow;s.grip+=(+up-s.grip)*(still?1:1-Math.exp(-seconds*10));s.lean+=((still?0:-dx*.022)-s.lean)*(1-Math.exp(-seconds*12));
    const near=Math.abs(goal.x-s.x)+Math.abs(goal.y-s.y)<.3&&Math.abs(+up-s.grip)<.003&&Math.abs(s.lean)<.002;
    if(near)Object.assign(s,{x:goal.x,y:goal.y,grip:+up,lean:0});
    if(s.coat&&!cover&&(held||place||(near&&!working))){s.coat=false;setCoat(null)}
    const size=.4+.6*s.grip,ax=CENTRE.x+(TARGET.x-CENTRE.x)*s.grip,ay=CENTRE.y+(TARGET.y-CENTRE.y)*s.grip,spraying=held&&t.down;
    const el=carrier.current;
    if(el){el.style.setProperty('--paint',cover?.colour??hex);el.style.transform=`translate3d(${s.x-ax*size}px,${s.y-ay*size}px,0) scale(${size})`;el.toggleAttribute('data-spraying',spraying||on);el.toggleAttribute('data-working',working)}
    if(spraying&&!document.elementsFromPoint(t.x,t.y).some(e=>e.closest('[data-sprayable]')))spray(t.x,t.y,hex,seconds,nozzle);else lift();
    if(sound||s.loud){const loud=sound&&(spraying||on);if(loud!==s.loud){hiss(loud);s.loud=loud}}
    const wet=runDrips(seconds),busy=draw.current?.({held:s.grip,lean:s.lean,spraying:spraying||on,still,seconds});
    if(!near||spraying||wet||busy||spot||working||!ready)s.frame=requestAnimationFrame(tick);else s.last=0;
  },[tool]);
  const wake=useCallback(()=>{const s=state.current;if(!s.frame)s.frame=requestAnimationFrame(tick)},[tick]);

  useEffect(()=>{
    const events=['resize','scroll','spot'];for(const e of events)addEventListener(e,wake,{passive:true});
    const load=setTimeout(()=>setEarly(true),900);
    return()=>{clearTimeout(load);for(const e of events)removeEventListener(e,wake);cancelAnimationFrame(state.current.frame);state.current.frame=0};
  },[wake]);
  useEffect(()=>{
    if(held!==null&&hidden)Object.assign(state.current,{x:tool.current!.x,y:tool.current!.y}); // picked up in the hero: start under the pointer
    tool.current!.down=false;wake();
    if(held===null)return;
    if(now.current.sound)rattle();
    if(matchMedia('(pointer:coarse)').matches)toast('Drag to spray. Use two fingers to scroll.',{id:'two-fingers'});
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onHold(null);else if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(e.shiftKey)redoStroke();else undoStroke()}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);
  },[held===null]);
  useEffect(wake,[wake,hidden,swatch.hex]);

  const fingers=useRef(new Map<number,number>()),began=useRef(0);
  const point=(e:React.PointerEvent)=>{
    const y=fingers.current.get(e.pointerId);if(y!==undefined)fingers.current.set(e.pointerId,e.clientY);
    if(fingers.current.size>1){if(y!==undefined)scrollBy({top:(y-e.clientY)/fingers.current.size,behavior:'instant'});return}
    Object.assign(tool.current!,{x:e.clientX,y:e.clientY});wake()};
  const press=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(e.button)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch')fingers.current.set(e.pointerId,e.clientY);
    if(fingers.current.size>1){ // the first finger was the start of a scroll, not a stroke
      if(tool.current!.down&&e.timeStamp-began.current<300)undoStroke();
      tool.current!.down=false;wake();return;
    }
    beginStroke();began.current=e.timeStamp;point(e);tool.current!.down=true;
    document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest('[data-sprayable]')).find(Boolean)?.dispatchEvent(new CustomEvent('spray',{detail:{hex:swatch.hex,x:e.clientX,y:e.clientY}}));
  };
  const release=(e:React.PointerEvent)=>{fingers.current.delete(e.pointerId);tool.current!.down=false;wake()};
  return <>
    {held!==null&&<div className="spray-area" onPointerMove={point} onPointerDown={press} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}/>}
    <button className="spray-dock" data-hidden={hidden||held!==null||undefined} tabIndex={held===null?0:-1} aria-label="Pick up the spray can" data-tip="Pick up the can and spray anywhere on the page" onClick={e=>{if(e.detail)Object.assign(tool.current!,{x:e.clientX,y:e.clientY});else Object.assign(tool.current!,{x:innerWidth/2,y:innerHeight/2});onHold(index)}}><CanIcon size={22}/></button>
    <div className="spray-can" ref={carrier} data-hidden={(hidden&&held===null)||undefined} style={{'--paint':swatch.hex} as React.CSSProperties} aria-hidden="true">
      <span className="spray-mist"/>{(held!==null||!hidden||(graffiti&&early))&&<Guard><Suspense fallback={null}><CanModel swatch={coat??swatch} draw={draw} wake={wake}/></Suspense></Guard>}
    </div>
    <AnimatePresence>{held!==null&&<motion.div className="spray-bar" role="toolbar" aria-label="Spray paint" initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} exit={{opacity:0,y:16}} transition={{duration:.2}}>
      {palette.map((s,i)=><button key={i} className="spray-swatch" aria-pressed={i===index} aria-label={`Spray ${s.role} ${s.hex}`} data-tip={`${s.role} ${s.hex}`} style={{background:s.hex,color:inkOn(s.hex)}} onClick={()=>onHold(i)}/>)}
      <span className="nozzles" role="group" aria-label="Nozzle">{NOZZLES.map((n,i)=><button key={n.label} className="icon-button" aria-pressed={i===tip} aria-label={`${n.label} nozzle`} data-tip={`${n.label} nozzle`} onClick={()=>setTip(i)}>{n.splatter?<i className="splat"/>:<i style={{width:7+n.size*6,height:7+n.size*6}}/>}</button>)}</span>
      <button className="icon-button" aria-pressed={blend} aria-label="Mix colours" data-tip="Mix with the paint already there" onClick={()=>setBlend(!blend)}><Blend size={17}/></button>
      <button className="icon-button" aria-pressed={under} aria-label="Behind the words" data-tip="Spray behind the words" onClick={()=>setUnder(!under)}><SendToBack size={17}/></button>
      <button className="icon-button" aria-label="Undo" data-tip="Undo (Ctrl+Z)" onClick={()=>{if(!undoStroke())toast('Nothing to undo')}}><Undo2 size={17}/></button>
      <button className="icon-button" aria-label="Redo" data-tip="Redo (Ctrl+Shift+Z)" onClick={()=>{if(!redoStroke())toast('Nothing to redo')}}><Redo2 size={17}/></button>
      <button className="icon-button" aria-label="Wipe" data-tip="Wipe off all your paint" onClick={()=>{wipe();wake()}}><Eraser size={17}/></button>
      <button className="icon-button" aria-label="Save as image" data-tip="Save the wall as an image" onClick={()=>saveWall().then(()=>toast.success('Wall saved as an image'),()=>toast.error('The image could not be saved'))}><ImageDown size={17}/></button>
      <button className="icon-button" aria-pressed={sound} aria-label="Sound" data-tip={sound?'Turn the spray sound off':'Turn the spray sound on'} onClick={()=>{if(!sound)rattle();setSound(!sound);wake()}}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>
      <button className="button" onClick={()=>onHold(null)}><X size={15}/> Put back</button>
    </motion.div>}</AnimatePresence>
  </>;
}

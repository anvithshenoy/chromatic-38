import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Copy } from 'lucide-react';
import { EASE } from './Controls';
import { describePalette, hexToHsl, hexToRgb, hslToHex, inkOn, nameColour, notations, scale, type Swatch } from './colorEngine';

const at=(hex:string,reach:number)=>{const {h,s}=hexToHsl(hex),a=(h-90)*Math.PI/180;return {x:Math.cos(a)*s*reach,y:Math.sin(a)*s*reach}};

/** A palette's fingerprint: one petal per colour. Direction is hue, length is strength, width is lightness. */
export function Dna({colors,size=40}:{colors:readonly string[];size?:number}){
  return <svg className="dna" viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true">{colors.map((hex,i)=>{
    const {h,s,l}=hexToHsl(hex),length=14+s*32,width=5+l*9;
    return <ellipse key={i} cx={0} cy={-length/2-2} rx={width} ry={length/2} fill={hex} transform={`rotate(${s<.02?i*360/colors.length:h})`}/>;
  })}</svg>;
}

/** The palette on a hue wheel, to bend by hand. The base turns everything with it; any other colour locks where it is dropped. */
export default function Wheel({palette,onBase,onLock,onCopy}:{palette:readonly Swatch[];onBase:(hex:string)=>void;onLock:(index:number,hex:string)=>void;onCopy:(text:string)=>void}){
  const disc=useRef<HTMLDivElement>(null),[chosen,setChosen]=useState(0),index=Math.min(chosen,palette.length-1),own=palette[index],{h,s,l}=hexToHsl(own.hex);
  // A grey has no hue and black has no saturation, so what the hand last did is kept while it drags.
  const hand=useRef({h,s});
  const set=(i:number,nh:number,ns:number,nl=hexToHsl(palette[i].hex).l)=>{hand.current={h:(nh%360+360)%360,s:Math.min(1,Math.max(0,ns))};const hex=hslToHex(hand.current.h,hand.current.s,Math.min(.98,Math.max(.02,nl)));if(i===0)onBase(hex);else onLock(i,hex)};
  const choose=(i:number)=>{setChosen(i);const c=hexToHsl(palette[i].hex);hand.current={h:c.h,s:c.s}};
  const drag=(e:React.PointerEvent<HTMLButtonElement>,i:number)=>{
    if(e.type==='pointerdown'){e.currentTarget.setPointerCapture(e.pointerId);choose(i);return}
    if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=disc.current!.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;
    set(i,Math.atan2(y,x)*180/Math.PI+90,Math.hypot(x,y)/.9);
  };
  const nudge=(e:React.KeyboardEvent,i:number)=>{
    const k=e.shiftKey?10:2,by={ArrowLeft:[-k,0],ArrowRight:[k,0],ArrowUp:[0,k/100],ArrowDown:[0,-k/100]}[e.key];
    if(by){e.preventDefault();set(i,hand.current.h+by[0],hand.current.s+by[1])}
  };
  const base=hexToHsl(palette[0].hex),turn=Math.round(((h-base.h)%360+540)%360-180),relation=index===0?'The colour everything else is built from.':s<.03||base.s<.03?'A grey, so it goes with any hue.':Math.abs(turn)<4?'The same hue as the base, at another lightness.':`${Math.abs(turn)}° round the wheel from the base.`;
  return <div className="wheel-panel">
    <div className="wheel" ref={disc}><svg viewBox="-100 -100 200 200" aria-hidden="true">{palette.map((c,i)=>{const p=at(c.hex,90);return <line key={i} x2={p.x} y2={p.y}/>})}</svg>
      {palette.map((c,i)=>{const p=at(c.hex,45),v=hexToHsl(c.hex);return <button key={i} role="slider" aria-label={`${c.role} on the hue wheel`} aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(v.h)} aria-valuetext={`${nameColour(c.hex)}, hue ${Math.round(v.h)}°, saturation ${Math.round(v.s*100)}%`} data-chosen={i===index||undefined} data-base={i===0||undefined} style={{left:`${50+p.x}%`,top:`${50+p.y}%`,background:c.hex,zIndex:i===index?2:undefined}} onPointerDown={e=>drag(e,i)} onPointerMove={e=>drag(e,i)} onFocus={()=>choose(i)} onKeyDown={e=>nudge(e,i)}/>})}
    </div>
    <div className="inspect">
      <div className="inspect-head"><h3>{own.role}</h3><p>{nameColour(own.hex)[0].toUpperCase()+nameColour(own.hex).slice(1)}. {relation}</p></div>
      <label className="slide">Lightness<input type="range" min={2} max={98} value={Math.round(l*100)} style={{'--track':`linear-gradient(90deg,#000,${hslToHex(h,s,.5)},#fff)`} as React.CSSProperties} onChange={e=>set(index,s<.005?hand.current.h:h,s<.005?hand.current.s:s,Number(e.target.value)/100)}/></label>
      <dl className="notations">{notations(own.hex).map(([name,text])=><div key={name}><dt>{name}</dt><dd><button className="mono" onClick={()=>onCopy(text)} aria-label={`Copy ${name} ${text}`}>{text}<Copy size={13}/></button></dd></div>)}</dl>
      <div className="ramp" role="group" aria-label={`Tints and shades of ${own.role}`}>{scale(own.hex).map((c,i)=><motion.button key={i} style={{background:c,color:inkOn(c),flexGrow:1}} whileHover={{flexGrow:1.5}} transition={{duration:.25,ease:EASE}} onClick={()=>onCopy(c)} aria-label={`Copy ${c}`}><span className="mono">{(i+1)*100}</span></motion.button>)}</div>
    </div>
  </div>;
}

/** What the palette is like, in words and three measures. */
export function Personality({palette}:{palette:readonly Swatch[]}){
  const colors=palette.map(c=>c.hex),p=describePalette(colors),{r,g,b}=hexToRgb(colors[0]);
  const meters=[['Cool','Warm',p.warm],['Soft','Vivid',p.vivid],['Flat','High contrast',p.range]] as const;
  return <div className="personality" style={{'--glow':`rgb(${r} ${g} ${b} / .25)`} as React.CSSProperties}><Dna colors={colors} size={112}/>
    <div><h3>{p.name}</h3><p><strong>{p.word}.</strong> {p.about} Suits {p.suits}.</p></div>
    <ul>{meters.map(([low,high,v])=><li key={low}><span>{low}</span><i role="img" aria-label={`${Math.round(v*100)}% towards ${high.toLowerCase()}`}><motion.b initial={false} animate={{left:`${v*100}%`}} transition={{duration:.5,ease:EASE}}/></i><span>{high}</span></li>)}</ul></div>;
}

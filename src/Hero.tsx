import { lazy, Suspense, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionTemplate, useReducedMotion, useScroll, useTransform, type MotionStyle } from 'motion/react';
import Guard from './Guard';
import { PaintLayer, Sprayed } from './Spray';
import { HARMONIES, inkOn, type Harmony, type Swatch } from './colorEngine';
import { ramp, shotLength } from './shot';

const Stage=lazy(()=>import('./Stage')); // three.js loads after the headline
const spring={type:'spring',duration:.6,bounce:.14} as const;
const rise=[.16,1,.3,1] as const;
/** In the order the stage places them: cap, nozzle, label, body. */
const PARTS=[['Cap','One colour starts it. Pick any base.'],['Nozzle','Spray this page, or any website you scan.'],['Label','Every HEX, ready for CSS, Tailwind, shadcn and Figma.'],['Can','A harmony rule mixes the rest of the set.']] as const;
/** 0 until the page starts to slide over the hero, 1 once it has. */
const useHandoff=()=>useTransform(useScroll().scrollY,y=>Math.min(1,Math.max(0,(y-shotLength())/innerHeight)));

export default function Hero({palette,harmony,held,onTake,onPick,onCopy,onBuild}:{held:number|null;onTake:(index:number,x:number,y:number)=>void;palette:Swatch[];harmony:Harmony;onPick:(h:Harmony)=>void;onCopy:(hex:string)=>void;onBuild:()=>void}){
  const still=useReducedMotion(),progress=useHandoff(),{scrollY}=useScroll();
  const shot=useTransform(scrollY,y=>{const length=shotLength();return length?Math.min(1,y/length):0});
  const scale=useTransform(progress,[0,1],[1,still?1:.94]),opacity=useTransform(progress,[.25,1],[1,0]);
  // Nearest moves fastest: foreground, then cans (in Stage), then the headline.
  const titleScale=useTransform(shot,v=>1+.16*ramp(v,0,.45)),titleFade=useTransform(shot,v=>1-ramp(v,.1,.36)),copyFade=useTransform(shot,v=>1-ramp(v,.02,.2)),inert=useTransform(shot,v=>v>.18?'hidden':'visible');
  const near=useTransform(shot,v=>1+1.6*ramp(v,0,.5)),nearFade=useTransform(shot,v=>1-ramp(v,.2,.5)),partsFade=useTransform(shot,v=>ramp(v,.68,.86)),partsShown=useTransform(shot,v=>v>.68?'visible':'hidden');
  const settle=(delay:number)=>({initial:{opacity:0,y:still?0:14},animate:{opacity:1,y:0},transition:{duration:.6,delay,ease:rise}});
  return <div className="hero-track"><div className="hero-marker"/><section className="hero" id="top"><motion.div className="hero-scene" style={{scale,opacity,'--a':palette[0].hex,'--b':palette[1].hex} as MotionStyle}>
    <motion.div className="wrap hero-title" style={{scale:titleScale,opacity:titleFade}}><h1 style={{'--ink':inkOn(palette[0].hex)} as React.CSSProperties}>{['Make colour','make sense'].map((line,i)=><span className="mask" key={line}><motion.span initial={still?{opacity:0}:{y:'108%'}} animate={still?{opacity:1}:{y:0}} transition={{duration:.85,delay:.05+i*.09,ease:rise}}>{line}</motion.span>{' '}</span>)}<Sprayed colour={palette[0].hex} index={0}/></h1></motion.div>
    <Guard><Suspense fallback={null}><Stage palette={palette} held={held} onTake={onTake}/></Suspense></Guard>
    <motion.div className="hero-near" style={{scale:near,opacity:nearFade}} aria-hidden="true"><i/><i/></motion.div>
    <motion.div className="wrap hero-inner" style={{opacity:copyFade,visibility:inert}}>
      <div className="hero-copy">
        <motion.p {...settle(.4)}>Start with one colour, pick a harmony rule and get the rest. Click a can to spray the page.</motion.p>
        <motion.div {...settle(.5)}><button className="button primary large" onClick={onBuild}>Build a palette</button></motion.div></div>
      <motion.div className="hero-foot" {...settle(.5)}>
        <div className="hero-rules" role="group" aria-label="Harmony rule">{HARMONIES.map(h=><button key={h.id} aria-pressed={h.id===harmony} onClick={()=>onPick(h.id)}>{h.id===harmony&&<motion.span className="tab-mark" layoutId="rule-mark" transition={spring}/>}{h.name}</button>)}</div>
        <div className="hero-strip"><AnimatePresence initial={false} mode="popLayout">{palette.map((s,i)=><motion.button key={i} layout transition={spring} initial={{opacity:0}} animate={{opacity:1,backgroundColor:s.hex}} exit={{opacity:0}} style={{color:inkOn(s.hex)}} onClick={()=>onCopy(s.hex)} aria-label={`Copy ${s.role} ${s.hex}`}><motion.span layout="position">{s.hex}</motion.span></motion.button>)}</AnimatePresence></div>
      </motion.div>
    </motion.div>
    {!still&&<motion.div className="parts" style={{opacity:partsFade,visibility:partsShown}}><ul>{PARTS.map(([name,text])=><li className="part" key={name}><strong>{name}</strong><span>{text}</span></li>)}</ul><button className="button primary large" onClick={onBuild}>Build yours</button></motion.div>}
    <PaintLayer/>
  </motion.div></section></div>;
}

/** Everything after the hero. It slides up over the pinned hero and widens to full bleed as it arrives. */
export function Curtain({children}:{children:ReactNode}){
  const still=useReducedMotion(),progress=useHandoff();
  const inset=useTransform(progress,[0,.9],[still?0:4,0]),round=useTransform(progress,[.5,.95],[still?0:28,0]);
  const clipPath=useMotionTemplate`inset(0 ${inset}vw 0 ${inset}vw round ${round}px ${round}px 0 0)`;
  return <motion.div className="curtain" style={{clipPath}}>{children}<PaintLayer/></motion.div>;
}

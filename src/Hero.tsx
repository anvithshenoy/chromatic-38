import { lazy, Suspense, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionTemplate, useReducedMotion, useScroll, useTransform, type MotionStyle } from 'motion/react';
import { PaintLayer, Sprayed } from './Spray';
import { HARMONIES, inkOn, type Harmony, type Swatch } from './colorEngine';

const Stage=lazy(()=>import('./Stage')); // three.js loads after the headline
const spring={type:'spring',duration:.6,bounce:.14} as const;
const rise=[.16,1,.3,1] as const;
/** 0 at the top of the page, 1 once the hero has been scrolled past. */
const useHandoff=()=>useTransform(useScroll().scrollY,y=>Math.min(1,Math.max(0,y/innerHeight)));

export default function Hero({palette,harmony,held,onTake,onPick,onCopy,onBuild}:{held:number|null;onTake:(index:number,x:number,y:number)=>void;palette:Swatch[];harmony:Harmony;onPick:(h:Harmony)=>void;onCopy:(hex:string)=>void;onBuild:()=>void}){
  const still=useReducedMotion(),progress=useHandoff();
  const scale=useTransform(progress,[0,1],[1,still?1:.94]),opacity=useTransform(progress,[.25,1],[1,0]);
  const settle=(delay:number)=>({initial:{opacity:0,y:still?0:14},animate:{opacity:1,y:0},transition:{duration:.6,delay,ease:rise}});
  return <div className="hero-track"><div className="hero-marker"/><section className="hero" id="top"><motion.div className="hero-scene" style={{scale,opacity,'--a':palette[0].hex,'--b':palette[1].hex} as MotionStyle}>
    <Suspense fallback={null}><Stage palette={palette} held={held} onTake={onTake}/></Suspense>
    <div className="wrap hero-inner">
      <div className="hero-copy"><h1 style={{'--ink':inkOn(palette[0].hex)} as React.CSSProperties}>{['Make colour','make sense'].map((line,i)=><span className="mask" key={line}><motion.span initial={still?{opacity:0}:{y:'108%'}} animate={still?{opacity:1}:{y:0}} transition={{duration:.85,delay:.05+i*.09,ease:rise}}>{line}</motion.span>{' '}</span>)}<Sprayed colour={palette[0].hex} index={0}/></h1>
        <motion.p {...settle(.4)}>Start with one colour, pick a harmony rule and get the rest. Click a can to spray the page.</motion.p>
        <motion.div {...settle(.5)}><button className="button primary large" onClick={onBuild}>Build a palette</button></motion.div></div>
      <motion.div className="hero-foot" {...settle(.5)}>
        <div className="hero-rules" role="group" aria-label="Harmony rule">{HARMONIES.map(h=><button key={h.id} aria-pressed={h.id===harmony} onClick={()=>onPick(h.id)}>{h.id===harmony&&<motion.span className="tab-mark" layoutId="rule-mark" transition={spring}/>}{h.name}</button>)}</div>
        <div className="hero-strip"><AnimatePresence initial={false} mode="popLayout">{palette.map((s,i)=><motion.button key={i} layout transition={spring} initial={{opacity:0}} animate={{opacity:1,backgroundColor:s.hex}} exit={{opacity:0}} style={{color:inkOn(s.hex)}} onClick={()=>onCopy(s.hex)} aria-label={`Copy ${s.role} ${s.hex}`}><motion.span layout="position">{s.hex}</motion.span></motion.button>)}</AnimatePresence></div>
      </motion.div>
    </div>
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

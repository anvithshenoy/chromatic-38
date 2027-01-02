import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CircleHelp } from 'lucide-react';

/** A small question mark that explains the control beside it. Works by pointer, keyboard and touch. */
export const Help=({about,children}:{about:string;children:string})=><button type="button" className="help" aria-label={`About ${about.toLowerCase()}`} data-tip={children}><CircleHelp size={15}/></button>;

/** Shows the `data-tip` of whatever is pointed at or focused. One for the whole site, so tips never stack or get cut off. */
export default function Tips(){
  const [tip,setTip]=useState<{text:string;target:Element}|null>(null),box=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let timer=0,near:Element|null=null,shown:Element|null=null,left=0;
    const hide=()=>{clearTimeout(timer);if(shown){left=performance.now();shown.removeAttribute('aria-describedby')}near=shown=null;setTip(null)};
    const show=(target:Element)=>{
      const text=target.getAttribute('data-tip');if(!text||!target.isConnected)return;
      if(shown&&shown!==target)shown.removeAttribute('aria-describedby');
      near=shown=target;if(text!==target.getAttribute('aria-label'))target.setAttribute('aria-describedby','tip');setTip({text,target});
    };
    const at=(e:Event)=>e.target instanceof Element?e.target.closest('[data-tip]'):null;
    const over=(e:PointerEvent)=>{
      if(e.pointerType==='touch')return;
      const target=at(e);if(target===near)return;
      hide();near=target;if(target)timer=window.setTimeout(()=>show(target),performance.now()-left<300?0:target.matches('.help')?120:450); // the next tip along comes at once
    };
    const focus=(e:FocusEvent)=>{const target=at(e);if(target?.matches(':focus-visible'))show(target)};
    const click=(e:MouseEvent)=>{const target=at(e);if(target?.matches('.help')&&!(shown===target&&e.detail&&matchMedia('(pointer:coarse)').matches))show(target);else hide()};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')hide()};
    const on=[['pointerover',over],['focusin',focus],['focusout',hide],['click',click],['keydown',key]] as const;
    for(const [name,f] of on)document.addEventListener(name,f as EventListener);
    document.documentElement.addEventListener('pointerleave',hide);addEventListener('scroll',hide,{passive:true,capture:true});
    return()=>{hide();for(const [name,f] of on)document.removeEventListener(name,f as EventListener);document.documentElement.removeEventListener('pointerleave',hide);removeEventListener('scroll',hide,{capture:true})};
  },[]);
  useLayoutEffect(()=>{
    const el=box.current;if(!el||!tip)return;
    const r=tip.target.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,below=r.top-h-8<8;
    el.style.left=`${Math.max(8,Math.min(document.documentElement.clientWidth-w-8,r.left+r.width/2-w/2))}px`;el.style.top=`${below?r.bottom+8:r.top-h-8}px`;
  },[tip]);
  return tip&&<motion.div className="tip" id="tip" role="tooltip" ref={box} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}} transition={{duration:.14,ease:[.23,1,.32,1]}}>{tip.text}</motion.div>;
}

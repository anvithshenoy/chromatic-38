import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Dna } from './Wheel';
import { contrastRatio, describePalette, inkOn, mergePalettes, sharedColours } from './colorEngine';

type Side={name:string;colors:readonly string[]};
const readable=(colors:readonly string[])=>{let n=0,all=0;colors.forEach((a,i)=>colors.forEach((b,j)=>{if(i<j){all++;if(contrastRatio(a,b)>=4.5)n++}}));return all?n/all:0};

/** Two saved palettes side by side: what they share, how they differ, and what they would make together. */
export default function Compare({a,b,onOpen,onClose}:{a:Side;b:Side;onOpen:(colors:string[])=>void;onClose:()=>void}){
  const box=useRef<HTMLElement>(null);
  useEffect(()=>box.current!.scrollIntoView({block:'start'}),[]); // it opens above the cards that were tapped
  const shared=sharedColours(a.colors,b.colors),mixed=mergePalettes(a.colors,b.colors),[x,y]=[a,b].map(s=>({...describePalette(s.colors),readable:readable(s.colors)}));
  const rows=[['Warmth',x.warm,y.warm],['Strength',x.vivid,y.vivid],['Light to dark',x.range,y.range],['Pairs that can carry text',x.readable,y.readable]] as const;
  const bar=(s:Side,side:0|1)=><div className="compare-side"><div><Dna colors={s.colors} size={44}/><h3>{s.name}</h3></div><div className="compare-bar">{s.colors.map((hex,i)=>{const n=shared.findIndex(p=>p[side]===i);return <span key={i} style={{background:hex,color:inkOn(hex)}}>{n>=0&&<b aria-label="In both">{n+1}</b>}</span>})}</div></div>;
  return <section ref={box} className="compare card" aria-label="Palette comparison">
    {bar(a,0)}{bar(b,1)}
    <p>{shared.length?`${shared.length} ${shared.length===1?'colour is':'colours are'} in both, marked with the same number.`:'They have no colour in common.'} {x.word===y.word?`Both feel ${x.word.toLowerCase()}.`:`The first feels ${x.word.toLowerCase()}, the second ${y.word.toLowerCase()}.`}</p>
    <dl>{rows.map(([label,p,q])=><div key={label}><dt>{label}</dt><dd><span className="mono">{Math.round(p*100)}%</span><i aria-hidden="true"><u style={{left:`${Math.min(p,q)*100}%`,right:`${100-Math.max(p,q)*100}%`}}/><b style={{left:`${p*100}%`,background:a.colors[0]}}/><b style={{left:`${q*100}%`,background:b.colors[0]}}/></i><span className="mono">{Math.round(q*100)}%</span></dd></div>)}</dl>
    <div className="compare-mix"><div className="compare-bar">{mixed.map(hex=><span key={hex} style={{background:hex}}/>)}</div><button className="button primary" disabled={mixed.length<3} onClick={()=>onOpen(mixed)}>Open the mix</button><button className="button" onClick={onClose}><X size={15}/> Close</button></div>
  </section>;
}

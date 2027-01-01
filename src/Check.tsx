import { useState } from 'react';
import { motion } from 'motion/react';
import { Lock } from 'lucide-react';
import { Tag } from './Spray';
import { contrastRatio, lookalikes, nameColour, readable, simulate, type Swatch, type Vision } from './colorEngine';

const VISIONS:readonly (readonly [Vision,string,string])[]=[['normal','Typical','Nothing changed.'],['protanopia','Protanopia','No red cones, so reds look dark and close to green.'],['deuteranopia','Deuteranopia','No green cones. The most common kind: reds, greens and browns run together.'],['tritanopia','Tritanopia','No blue cones, which is rare. Blues and greens run together.'],['grey','Greyscale','No hue at all, as in a black and white print.']];

/** Which colours can carry text on which, why, and how the palette looks to other eyes. */
export default function Check({palette,onLock}:{palette:readonly Swatch[];onLock:(index:number,hex:string)=>void}){
  const [vision,setVision]=useState<Vision>('normal'),[pair,setPair]=useState({text:palette.length,on:0});
  const texts=[...palette,{role:'White',hex:'#FFFFFF'},{role:'Black',hex:'#000000'}],text=texts[Math.min(pair.text,texts.length-1)],onIndex=Math.min(pair.on,palette.length-1),on=palette[onIndex],textIndex=Math.min(pair.text,texts.length-1);
  const ratio=contrastRatio(text.hex,on.hex),same=text.hex===on.hex,fixText=textIndex<palette.length,index=fixText?textIndex:onIndex,fixed=ratio<4.5&&!same?readable(palette[index].hex,fixText?on.hex:text.hex):null;
  const works=palette.flatMap((b,j)=>texts.filter((t,i)=>i!==j&&contrastRatio(t.hex,b.hex)>=4.5)).length,all=palette.length*(texts.length-1);
  const alike=lookalikes(palette.map(c=>c.hex),vision),seen=(hex:string)=>simulate(hex,vision);
  const verdict=same?'This is one colour on itself, so nothing shows.':ratio>=7?'Passes AAA. Comfortable for long reading, even with low vision.':ratio>=4.5?'Passes AA for all text.':ratio>=3?'Only for large text (24px, or 19px bold), icons and button edges. Small text needs 4.5:1.':`Too close. Both are about as light as each other${nameColour(text.hex)===nameColour(on.hex)?'':', and a different hue does not help: reading depends on light against dark'}.`;
  return <section className="check" id="check"><div className="wrap">
    <div className="panel-heading"><div><h2><Tag colour={palette[palette.length-1].hex} index={palette.length-1}>Can everyone read it?</Tag></h2><p>{works} of {all} pairings can carry small text. Each row is one text colour. Full tiles pass, smaller ones are for large text only, dots fail.</p></div>
      <div className="segmented" role="group" aria-label="See it as">{VISIONS.map(([id,name])=><button key={id} data-tip={VISIONS.find(v=>v[0]===id)![2]} aria-pressed={vision===id} onClick={()=>setVision(id)}>{vision===id&&<motion.span className="segment-mark" layoutId="vision-mark" transition={{type:'spring',duration:.5,bounce:.12}}/>}<span>{name}</span></button>)}</div></div>
    <div className="check-grid">
      <div className="matrix" style={{'--n':palette.length} as React.CSSProperties}>
        {texts.map((t,i)=><div className="matrix-row" role="group" aria-label={`${t.role} text`} key={i}><i style={{background:seen(t.hex)}} data-tip={`${t.role} text`}/>{palette.map((b,j)=>{
          const r=contrastRatio(t.hex,b.hex);
          return <button key={j} aria-pressed={i===textIndex&&j===onIndex} aria-label={`${t.role} on ${b.role}, ${r.toFixed(1)} to 1, ${r>=4.5?'passes':r>=3?'large text only':'fails'}`} onClick={()=>setPair({text:i,on:j})}><motion.span initial={false} animate={{scale:r>=4.5?1:r>=3?.62:.24}} transition={{type:'spring',duration:.5,bounce:.2}} style={{background:seen(b.hex),color:seen(t.hex)}}>{r>=3&&'Aa'}</motion.span></button>})}</div>)}
      </div>
      <div className="verdict">
        <div className="specimen" style={{background:seen(on.hex),color:seen(text.hex)}}><strong>{text.role} on {on.role}</strong><span>The quick brown fox jumps over the lazy dog.</span></div>
        <p aria-live="polite"><b>{ratio.toFixed(1)}:1</b> {verdict}</p>
        {fixed&&<div className="fix"><span className="specimen" style={fixText?{background:seen(on.hex),color:seen(fixed)}:{background:seen(fixed),color:seen(text.hex)}}>Aa</span><p>{palette[index].role} at {fixed} reaches {contrastRatio(fixed,fixText?on.hex:text.hex).toFixed(1)}:1.</p><button className="button" onClick={()=>onLock(index,fixed)}><Lock size={14}/> Use it</button></div>}
        <div className="vision"><div className="vision-strip">{palette.map((c,i)=><i key={i} style={{background:seen(c.hex)}}/>)}</div><p>{VISIONS.find(([id])=>id===vision)![2]} {vision!=='normal'&&(alike.length?`Hard to tell apart: ${alike.slice(0,3).map(([a,b])=>`${palette[a].role} and ${palette[b].role}`).join('; ')}${alike.length>3?`, and ${alike.length-3} more`:''}. Add a label or icon where they meet.`:'Every colour here can still be told apart.')}</p>{vision!=='normal'&&<p className="mono">A simulation at full strength. Real eyes vary.</p>}</div>
      </div>
    </div>
  </div></section>;
}

import { useRef, useState } from 'react';
import { contrastRatio, type Swatch } from './colorEngine';

const PAPER='#FEF8E8',INK='#191A18';
export const inkOn=(hex:string)=>contrastRatio(hex,PAPER)>contrastRatio(hex,INK)?PAPER:INK;

// One resting place per swatch; eight is the largest palette size.
const SLOTS=[[5,1,-6],[56,0,5],[9,52,4],[57,52,-4],[32,26,3],[33,49,-3],[3,28,-2],[62,25,6]];

/** The live palette as a tray of draggable prints. Pointer-only by design: the swatch grid is the accessible equivalent. */
export default function Deck({palette}:{palette:Swatch[]}){
  const [moved,setMoved]=useState<Record<number,[number,number]>>({});
  const [order,setOrder]=useState<number[]>([]);
  const start=useRef<[number,number]>([0,0]);
  const down=(e:React.PointerEvent<HTMLDivElement>,i:number)=>{
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x,y]=moved[i]??[0,0]; start.current=[e.clientX-x,e.clientY-y];
    setOrder(p=>[...p.filter(n=>n!==i),i]);
  };
  const move=(e:React.PointerEvent<HTMLDivElement>,i:number)=>{
    const card=e.currentTarget; if(!card.hasPointerCapture(e.pointerId))return;
    const tray=card.parentElement!;
    const clamp=(v:number,rest:number,room:number)=>Math.max(-rest,Math.min(room-rest,v));
    const x=clamp(e.clientX-start.current[0],card.offsetLeft,tray.clientWidth-card.offsetWidth);
    const y=clamp(e.clientY-start.current[1],card.offsetTop,tray.clientHeight-card.offsetHeight);
    setMoved(p=>({...p,[i]:[x,y]}));
  };
  return <div className="deck">
    <div className="deck-bar"><span className="deck-title">Your palette</span><button className="deck-reset" onClick={()=>{setMoved({});setOrder([])}}>Tidy deck</button></div>
    <div className="deck-tray" aria-hidden="true">{palette.map((s,i)=>{
      const [left,top,angle]=SLOTS[i%SLOTS.length]; const [x,y]=moved[i]??[0,0];
      return <div className="print" key={i} onPointerDown={e=>down(e,i)} onPointerMove={e=>move(e,i)}
        style={{left:`${left}%`,top:`${top}%`,rotate:`${angle}deg`,translate:`${x}px ${y}px`,zIndex:order.includes(i)?palette.length+order.indexOf(i):i}}>
        <div className="print-colour" style={{background:s.hex}}/><p>{s.role}<span>{s.hex}</span></p>
      </div>})}</div>
    <div className="deck-bar deck-foot"><span>Drag the prints around</span><span>{palette.length} colours</span></div>
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Copy, Download, Plus, Shuffle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ColourPicker, Select, Tabs } from './Controls';
import { Tag } from './Spray';
import { Dna } from './Wheel';
import { drawArt, type Style } from './art';
import { KEY, readTools } from './css';
import { facesOf } from './fontFiles';
import { fontOf, webFonts } from './pairs';
import { drawPoster, type Picture, type Poster } from './poster';
import { describePalette, gradientCss, mix, type Gradient, type Swatch } from './colorEngine';

const STYLES:readonly (readonly [Style,string,string])[]=[['spray','Spray','Loose bursts of paint with drips.'],['tiles','Tiles','A grid of simple cut shapes.'],['ridges','Ridges','Layered hills, light at the back.']];
const SIZES=[{value:'desktop',label:'Desktop, 3840 × 2160',w:3840,h:2160},{value:'phone',label:'Phone, 1290 × 2796',w:1290,h:2796},{value:'square',label:'Square, 2048 × 2048',w:2048,h:2048}] as const;
const TYPES=[['linear','Linear','Colours run in a straight line.'],['radial','Radial','Colours spread out from the middle.'],['conic','Conic','Colours sweep round like a clock hand.']] as const;

function save(canvas:HTMLCanvasElement,name:string){
  canvas.toBlob(blob=>{
    if(!blob){toast.error('The image could not be made. Try a smaller size.');return}
    const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast.success('Image saved');
  },'image/png');
}

function Artwork({colors}:{colors:string[]}){
  const canvas=useRef<HTMLCanvasElement>(null),[style,setStyle]=useState<Style>('spray'),[seed,setSeed]=useState(38),[size,setSize]=useState<typeof SIZES[number]['value']>('desktop'),{w,h}=SIZES.find(s=>s.value===size)!;
  const key=colors.join();
  useEffect(()=>{
    const el=canvas.current!,k=1400/Math.max(w,h);el.width=Math.round(w*k);el.height=Math.round(h*k);
    drawArt(el.getContext('2d')!,el.width,el.height,key.split(','),style,seed);
  },[key,style,seed,w,h]);
  const download=()=>{const full=document.createElement('canvas');full.width=w;full.height=h;const c=full.getContext('2d');if(!c){toast.error('The image could not be made. Try a smaller size.');return}drawArt(c,w,h,colors,style,seed);save(full,`chromatic-38-${style}-${seed}.png`)};
  return <section className="artwork"><div className="artwork-frame" data-size={size}><canvas ref={canvas} role="img" aria-label={`Generated ${style} artwork in ${colors.join(', ')}`}/></div>
    <div className="lab-bar"><Tabs id="style-mark" label="Artwork style" options={STYLES} value={style} onChange={setStyle}/><button className="button" data-tip="Draw a new picture with the same style and colours" onClick={()=>setSeed(Math.floor(Math.random()*1e6))}><Shuffle size={15}/> Another one</button><div className="lab-end"><Select label="Image size" value={size} options={SIZES} onChange={setSize}/><button className="button primary" onClick={download}><Download size={15}/> Download</button></div></div></section>;
}

/** A stop holds a place in the palette, so it follows the palette, or a colour of its own. */
type Mark={id:number;colour:number|string;at:number};
let ids=0;
const spread=(order:number[]):Mark[]=>order.map((colour,i)=>({id:ids++,colour,at:order.length>1?i/(order.length-1)*100:0}));

function GradientLab({colors}:{colors:string[]}){
  const all=colors.map((_,i)=>i),[type,setType]=useState<Gradient['type']>('linear'),[angle,setAngle]=useState(115),[marks,setMarks]=useState<Mark[]>(()=>spread(all.slice(0,4))),[chosen,setChosen]=useState(0);
  const bar=useRef<HTMLDivElement>(null),view=useRef<HTMLDivElement>(null);
  const hexOf=(m:Mark)=>typeof m.colour==='string'?m.colour:colors[m.colour%colors.length],stops=marks.map(m=>({hex:hexOf(m),at:m.at})),own=marks.find(m=>m.id===chosen)??marks[0];
  const change=(id:number,to:Partial<Mark>)=>setMarks(list=>list.map(m=>m.id===id?{...m,...to}:m));
  const place=(e:{clientX:number})=>{const r=bar.current!.getBoundingClientRect();return Math.min(100,Math.max(0,(e.clientX-r.left)/r.width*100))};
  const add=(at:number)=>{
    if(marks.length>=10){toast('Ten stops is the limit.');return}
    const sorted=[...stops].sort((a,b)=>a.at-b.at),next=sorted.find(s=>s.at>=at)??sorted[sorted.length-1],last=[...sorted].reverse().find(s=>s.at<=at)??sorted[0],id=ids++;
    setMarks(list=>[...list,{id,at,colour:next.at===last.at?last.hex:mix(last.hex,next.hex,(at-last.at)/(next.at-last.at))}]);setChosen(id);
  };
  const remove=(id:number)=>{if(marks.length<3){toast('A gradient needs two colours.');return}setMarks(list=>list.filter(m=>m.id!==id));setChosen(marks.find(m=>m.id!==id)!.id)};
  const widest=()=>{const s=[...stops].sort((a,b)=>a.at-b.at);let best=0;for(let i=1;i<s.length;i++)if(s[i].at-s[i-1].at>s[best+1].at-s[best].at)best=i-1;return (s[best].at+s[best+1].at)/2};
  const aim=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(type==='radial')return;
    if(e.type==='pointerdown')e.currentTarget.setPointerCapture(e.pointerId);else if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=view.current!.getBoundingClientRect();setAngle((Math.round(Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI)+450)%360);
  };
  const css=gradientCss({type,angle,stops}),preset=(next:Mark[])=>{setMarks(next);setChosen(next[0].id)};
  const copy=async()=>{try{await navigator.clipboard.writeText(`background: ${css};`);toast.success('Gradient copied',{description:'One line of CSS that looks the same in every browser.'})}catch{toast('Clipboard unavailable')}};
  const download=()=>{
    const el=document.createElement('canvas'),w=el.width=2400,h=el.height=1350,c=el.getContext('2d')!,a=(angle-90)*Math.PI/180,half=Math.abs(w*Math.cos(a))/2+Math.abs(h*Math.sin(a))/2;
    const g=type==='linear'?c.createLinearGradient(w/2-Math.cos(a)*half,h/2-Math.sin(a)*half,w/2+Math.cos(a)*half,h/2+Math.sin(a)*half):type==='radial'?c.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2):c.createConicGradient(a,w/2,h/2);
    for(const m of css.matchAll(/(#[\dA-F]{6}) ([\d.]+)%/g))g.addColorStop(Number(m[2])/100,m[1]);
    c.fillStyle=g;c.fillRect(0,0,w,h);save(el,`chromatic-38-${type}-gradient.png`);
  };
  return <section className="gradient-lab">
    <div className="panel-heading"><div><h2><Tag colour={colors[1]} index={1}>Blend it</Tag></h2><p>Slide the stops, or tap the bar to add one.{type!=='radial'&&' Drag across the picture to turn it.'}</p></div><Tabs id="type-mark" label="Gradient type" options={TYPES} value={type} onChange={setType}/></div>
    <div className="gradient-view" ref={view} data-turns={type!=='radial'||undefined} style={{background:css}} onPointerDown={aim} onPointerMove={aim}>{type!=='radial'&&<span aria-hidden="true" style={{rotate:`${angle}deg`}}/>}</div>
    <div className="gradient-bar" ref={bar} style={{background:gradientCss({type:'linear',angle:90,stops})}} onClick={e=>{if(e.target===e.currentTarget)add(place(e))}}>
      {marks.map((m,i)=><button key={m.id} role="slider" aria-label={`Stop ${i+1}, ${hexOf(m)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m.at)} data-chosen={m.id===own.id||undefined} style={{left:`${m.at}%`,background:hexOf(m)}} onFocus={()=>setChosen(m.id)}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setChosen(m.id)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))change(m.id,{at:place(e)})}}
        onKeyDown={e=>{const k=e.shiftKey?10:1,by={ArrowLeft:-k,ArrowDown:-k,ArrowRight:k,ArrowUp:k}[e.key];if(by){e.preventDefault();change(m.id,{at:Math.min(100,Math.max(0,m.at+by))})}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove(m.id)}}}/>)}</div>
    <div className="lab-bar">
      <div className="stop-tools"><span className="field-label">This stop</span><ColourPicker value={hexOf(own)} onChange={hex=>change(own.id,{colour:hex})} label="Stop colour"/>{colors.map((hex,i)=><button key={i} className="chip" style={{background:hex}} aria-pressed={own.colour===i} aria-label={`Use ${hex}`} onClick={()=>change(own.id,{colour:i})}/>)}<button className="icon-button" aria-label="Add a stop" data-tip="Add a colour in the widest gap" onClick={()=>add(widest())}><Plus size={16}/></button><button className="icon-button" aria-label="Remove this stop" data-tip="Remove the chosen colour (Delete)" onClick={()=>remove(own.id)}><Trash2 size={15}/></button></div>
      {type!=='radial'&&<label className="slide">Angle <span className="mono">{Math.round(angle)}°</span><input type="range" min={0} max={359} value={Math.round(angle)} onChange={e=>setAngle(Number(e.target.value))}/></label>}
    </div>
    <div className="lab-bar"><div className="presets" role="group" aria-label="Start from"><button className="button" onClick={()=>preset(spread(all))}>Whole palette</button><button className="button" onClick={()=>preset(spread(all.slice(0,2)))}>Two colours</button><button className="button" onClick={()=>preset(spread([...all.slice(0,3),...all.slice(0,2).reverse()]))}>There and back</button><button className="button" onClick={()=>preset(all.slice(0,5).flatMap((colour,i,l)=>[{id:ids++,colour,at:i/l.length*100},{id:ids++,colour,at:(i+1)/l.length*100}]))}>Hard bands</button></div>
      <div className="lab-end"><button className="button primary" onClick={copy}><Copy size={15}/> Copy CSS</button><button className="button" onClick={download}><Download size={15}/> Image</button></div></div>
  </section>;
}

const PICTURES:readonly (readonly [Picture,string,string])[]=[...STYLES,['pattern','Pattern','Your pattern from the Tools page.'],['shape','Shape','Your shape from the Tools page.']];
const SHEETS=[{value:'square',label:'Square post, 2160 × 2160',w:2160,h:2160},{value:'story',label:'Story, 1080 × 1920',w:1080,h:1920},{value:'print',label:'A4 to print, 2480 × 3508',w:2480,h:3508}] as const;

function PosterMaker({colors}:{colors:string[]}){
  const canvas=useRef<HTMLCanvasElement>(null),[tools]=useState(()=>{try{return readTools(localStorage.getItem(KEY))}catch{return readTools(null)}}),[size,setSize]=useState<typeof SHEETS[number]['value']>('square'),[ready,setReady]=useState(false);
  const [poster,setPoster]=useState<Poster>({headline:'Paint the town on Sunday',line:'Bring old clothes. Doors open at 10:30.',picture:'shape',ground:0,seed:0}),{w,h}=SHEETS.find(s=>s.value===size)!,key=colors.join(),set=(to:Partial<Poster>)=>setPoster(p=>({...p,...to}));
  const {heading,body}=tools.fonts,fonts=webFonts(tools.fonts);
  // A canvas does not wait for fonts, so nothing is drawn until they are here. If one fails, the fallback font is used.
  useEffect(()=>{let on=true;Promise.allSettled(fonts.map(f=>document.fonts.load(`${f.weight} 40px '${f.name}'`))).then(()=>{if(on)setReady(true)});return()=>{on=false}},[]);
  useEffect(()=>{
    if(!ready)return;
    const el=canvas.current!,k=1200/Math.max(w,h);el.width=Math.round(w*k);el.height=Math.round(h*k);
    drawPoster(el.getContext('2d')!,el.width,el.height,key.split(','),tools,poster);
  },[key,poster,ready,tools,w,h]);
  const download=()=>{const full=document.createElement('canvas');full.width=w;full.height=h;const c=full.getContext('2d');if(!c){toast.error('The image could not be made. Try a smaller size.');return}drawPoster(c,w,h,colors,tools,poster);save(full,`chromatic-38-poster-${size}.png`)};
  return <section className="gradient-lab poster-lab" id="poster" aria-labelledby="poster-title"><style>{facesOf(fonts)}</style>
    <div className="panel-heading"><div><h2 id="poster-title"><Tag colour={colors[2%colors.length]} index={2}>Poster</Tag></h2><p>Type something and it fits itself to the page. Set in {fontOf(heading).name}{heading!==body&&` and ${fontOf(body).name}`}, which you can change in <Link className="underline-link" to="/tools#tool-fonts">Tools</Link>.</p></div></div>
    <div className="poster-grid"><div className="poster-words">
      <div className="field"><label htmlFor="poster-headline">Headline</label><div className="input"><input id="poster-headline" maxLength={80} value={poster.headline} onChange={e=>set({headline:e.target.value})}/></div></div>
      <div className="field"><label htmlFor="poster-line">Smaller line</label><div className="input"><input id="poster-line" maxLength={120} value={poster.line} onChange={e=>set({line:e.target.value})}/></div></div>
      <Select label="Picture" value={poster.picture} options={PICTURES.map(([value,label])=>({value,label}))} onChange={picture=>set({picture})}/>
      <div className="stop-tools" role="group" aria-label="Background"><span className="field-label">Background</span>{colors.map((hex,i)=><button key={i} className="chip" style={{background:hex}} aria-pressed={poster.ground%colors.length===i} aria-label={`Use ${hex}`} onClick={()=>set({ground:i})}/>)}</div>
      <Select label="Size" value={size} options={SHEETS} onChange={setSize}/>
      <div className="button-row"><button className="button primary" disabled={!ready} onClick={download}><Download size={15}/> Download poster</button>{poster.picture!=='pattern'&&<button className="button" data-tip="Keep the words and draw the picture again" onClick={()=>set({seed:1+Math.floor(Math.random()*1e6)})}><Shuffle size={15}/> Another picture</button>}</div>
    </div><div className="artwork-frame"><canvas ref={canvas} role="img" aria-label={`Poster: ${poster.headline}. ${poster.line}`}/></div></div></section>;
}

/** Things made from the palette: generated artwork, gradients and posters. */
export default function Art({palette,onRandom}:{palette:Swatch[];onRandom:()=>void}){
  const colors=palette.map(c=>c.hex);
  return <div className="wrap panel art">
    <div className="panel-heading"><div><h1><Tag colour={colors[0]} index={0}>Make something with it</Tag></h1><p>Artwork, gradients and posters in your palette.</p></div>
      <div className="art-palette"><Dna colors={colors} size={52}/><div><strong>{describePalette(colors).name}</strong><Link className="underline-link" to="/#studio">Change the palette</Link></div><button className="icon-button outlined" onClick={onRandom} aria-label="Random palette" data-tip="Try a random base colour (Space)"><Shuffle size={16}/></button></div></div>
    <Artwork colors={colors}/><GradientLab colors={colors}/><PosterMaker colors={colors}/>
  </div>;
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { animate, useReducedMotion } from 'motion/react';
import { ColourPicker, EASE, Loader } from './Controls';
import type { SprayEvent } from './Spray';
import type { Scan } from './audit';
import { contrastIssues, familyAt, familyOf, groupShades, normalizeHex, recolour, rgbToHex, siteTheme, type Change, type Family, type Pair, type Scanned, type Swatch } from './colorEngine';
import { ArrowDown, ArrowUp, Columns2, Copy, Grid3x3, Maximize2, Minimize2, Moon, ScanSearch, Sun, X } from 'lucide-react';

export type ScanResult=Scan;
type View={id:string;url:string;image:string;controls:string[];colors:Scanned[];css:string;pairs:Pair[];before?:string};

export async function post<T>(path:string,body:object):Promise<T>{
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:true});
  const data=await response.json().catch(()=>null);
  // The host answers for a scan service that is down or paused, with a page rather than our JSON.
  if(!data&&response.status>=500)throw new Error('The scanner is unavailable right now. Try again in a few minutes.');
  // Static hosting answers 404, or the page itself, when the scan service is not connected.
  if(!data)throw new Error('Scanning is not switched on for this site yet. Turn on sample data to see how it works.');
  if(!response.ok)throw new Error(data?.message||`The scanner is not available (${response.status}).`);
  return data as T;
}

/** A family's shades, light to dark. */
export const Shades=({family,paint=h=>h}:{family:Family;paint?:(hex:string)=>string})=><span className="shades" aria-hidden="true">{family.shades.map(s=><i key={s.hex} data-tip={`${s.role} ${s.hex}`} style={{background:paint(s.hex)}}/>)}</span>;

/** The size of window a site is opened in. */
export type Device='desktop'|'phone';
/** The page's own width. A phone's picture has more pixels than that, and a scan service that does not know phones sends a desktop. */
const wideOf=(img:HTMLImageElement)=>img.naturalWidth>=1280?1280:390;
/** A picture of a whole page, to scroll in place. Given the old picture too, a line drags between them. `start` is where on the page to open. */
export function Screen({image,phone,colours,alt,before,beforeAlt,busy,start,onTall,onClick,children}:{image:string;phone:boolean;colours?:readonly string[];alt:string;before?:string;beforeAlt?:string;busy:string;start?:number;onTall:(tall:boolean)=>void;onClick?:React.MouseEventHandler<HTMLImageElement>;children?:React.ReactNode}){
  const box=useRef<HTMLDivElement>(null),opened=useRef(false),[split,setSplit]=useState(50),[held,setHeld]=useState(false),[shape,setShape]=useState(''),[narrow,setNarrow]=useState(phone),free=()=>setHeld(false);
  const load=(e:React.SyntheticEvent<HTMLImageElement>)=>{
    const img=e.currentTarget;setShape(`auto ${img.naturalWidth}/${img.naturalHeight}`);const wide=wideOf(img);setNarrow(wide<1280);onTall(img.naturalHeight/img.naturalWidth*wide>(wide<1280?844:800)+1);
    if(!opened.current&&start)box.current!.scrollTop=start*img.clientWidth/wide-box.current!.clientHeight/2;
    opened.current=true;
  };
  return <div className="preview-screen" ref={box} data-phone={narrow||undefined} data-sprayable={onClick?'':undefined} aria-busy={!!busy} tabIndex={0} role="group" aria-label="The website. Scroll to see the rest.">{image&&<div className="preview-page">
    <img src={image} alt={alt} style={{aspectRatio:shape||undefined}} draggable={false} onLoad={load} onClick={onClick}/>{children}
    {before&&<><img className="preview-before" src={before} alt={beforeAlt} style={{clipPath:`inset(0 ${100-split}% 0 0)`}}/>
      <div className="split"><div><span className="compare-line" style={{left:`${split}%`}}/><input className="compare-range" type="range" min={0} max={100} value={split} aria-label="How much of the original to show" onChange={e=>setSplit(Number(e.target.value))} onPointerDown={()=>setHeld(true)} onPointerUp={free} onPointerCancel={free} onLostPointerCapture={free}/>
        <span className="split-tag" data-held={held||undefined} aria-hidden="true" style={{right:`${100-split}%`}}>Before</span><span className="split-tag" data-held={held||undefined} aria-hidden="true" style={{left:`${split}%`}}>After</span></div></div></>}
  </div>}{!image&&busy&&<Loader title={busy} colours={colours}/>}</div>;
}

/** Lets a section fill the window. iPhone Safari has no full screen for parts of a page, so it is laid over everything and the rest is switched off. */
export function useFull(){
  const ref=useRef<HTMLElement>(null),[full,setFull]=useState(false),at=useRef(0),first=useRef(true),still=useReducedMotion(),screen=()=>ref.current?.querySelector('.preview-screen'),wide=(s:Element)=>s.querySelector('.preview-page')?.clientWidth||1;
  // The picture changes size, so the place on the page is kept and not the number of pixels.
  const turn=(to:boolean)=>{const s=screen();at.current=s?s.scrollTop/wide(s):0;setFull(to)};
  useLayoutEffect(()=>{const s=screen();if(s)s.scrollTop=at.current*wide(s)},[full]);
  useLayoutEffect(()=>{
    if(first.current){first.current=false;return}
    if(still||!ref.current)return;
    // No fade: the page would show through on the way in, and the preview would blink on the way out.
    const move=animate(ref.current,{scale:[full?.97:1.02,1]},{duration:.24,ease:EASE});return()=>move.complete();
  },[full,still]);
  useEffect(()=>{
    if(!full)return;
    const off:HTMLElement[]=[],page=document.documentElement,was=page.style.overflow;
    for(let n:HTMLElement|null=ref.current;n&&n!==document.body;n=n.parentElement)for(const s of n.parentElement?.children??[])if(s!==n&&s instanceof HTMLElement&&!s.inert&&!s.matches('[aria-live]')){s.inert=true;off.push(s)} // messages stay on
    page.style.overflow='hidden';
    return()=>{page.style.overflow=was;off.forEach(s=>{s.inert=false})};
  },[full]);
  // Escape closes an open colour picker first.
  const onKeyDown=(e:React.KeyboardEvent)=>{if(full&&e.key==='Escape'&&!ref.current?.querySelector('[aria-expanded=true]'))turn(false)};
  return {props:{ref,onKeyDown,'data-full':full||undefined},button:<button className="icon-button" aria-label={full?'Leave full screen':'Full screen'} data-tip={full?'Leave full screen':'Full screen'} onClick={()=>turn(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>};
}

/** A window onto the site as the server's browser sees it. Switch its theme, then scan that state. */
export default function SitePreview({url,device,palette,onScan,onClose}:{url:string;device:Device;palette:Swatch[];onScan:(r:ScanResult)=>void;onClose:()=>void}){
  const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState('Opening the website…'),[error,setError]=useState(''),[dark,setDark]=useState(false);
  const [changes,setChanges]=useState<Change[]>([]),sent=useRef('[]');
  const id=useRef('');
  useEffect(()=>{
    let gone=false;
    const close=(open:string)=>{if(open)void post('/api/preview',{id:open,action:'close'}).catch(()=>{})};
    // The delay skips the throwaway mount in React's strict mode, which would open a second browser.
    const start=setTimeout(()=>post<View>('/api/preview',{url,view:device}).then(v=>{if(gone)close(v.id);else{id.current=v.id;setView(v)}},e=>{if(!gone)setError(e.message)}).finally(()=>{if(!gone)setBusy('')}),50);
    const leave=()=>close(id.current);addEventListener('pagehide',leave);
    return()=>{gone=true;clearTimeout(start);removeEventListener('pagehide',leave);leave();id.current=''};
  },[url,device]);
  const families=useMemo(()=>groupShades(view?.colors??[]),[view]),bases=families.map(f=>f.hex);
  const changeFor=(f:Family)=>changes.find(c=>familyOf(c.from,bases)===f.hex);
  const setFamily=(f:Family,to:string)=>{const from=changeFor(f)?.from??f.hex;setChanges(p=>[...p.filter(c=>c.from!==from),...(to===from?[]:[{from,to}])])};
  const act=async(body:object,label:string)=>{
    if(busy||!view)return;
    setBusy(label);sent.current=JSON.stringify(changes);
    try{setView(await post<View>('/api/preview',{id:view.id,changes,...body}));return true}
    catch(e){toast.error(e instanceof Error?e.message:'The preview failed.')}
    finally{setBusy('')}
  };
  const scanView=async()=>{
    setBusy('Scanning this view…');
    // A scan service from before the audit does not know this action. It still has the colours.
    try{onScan(await post<Scan>('/api/preview',{id:view!.id,action:'inspect'}).catch((e:Error)=>{if(e.message==='Unknown preview action.')return {url:view!.url,colors:view!.colors};throw e}));toast.success('Colours scanned',{description:'They are in the Report tab.'})}
    catch(e){toast.error(e instanceof Error?e.message:'The scan failed.')}
    finally{setBusy('')}
  };
  // Dragging a picker changes colour constantly; repaint once it pauses and the last repaint is back.
  const waiting=JSON.stringify(changes)!==sent.current;
  useEffect(()=>{if(!view||busy||!waiting)return;const timer=setTimeout(()=>act({action:'recolour'},'Applying colours…'),250);return()=>clearTimeout(timer)});
  const full=useFull(),section=full.props.ref,[tall,setTall]=useState(true);
  // Spraying the page recolours whichever colour was hit.
  useEffect(()=>{
    const el=section.current!.querySelector('.preview-screen')!,hit=(event:Event)=>{
      const img=el.querySelector('img');if(!img)return;
      const {hex,x,y}=(event as SprayEvent).detail,r=img.getBoundingClientRect(),dot=document.createElement('canvas');dot.width=dot.height=1;
      const ctx=dot.getContext('2d')!;ctx.drawImage(img,(x-r.left)/r.width*img.naturalWidth,(y-r.top)/r.height*img.naturalHeight,1,1,0,0,1,1);
      const [red,g,b]=ctx.getImageData(0,0,1,1).data,family=familyAt(rgbToHex(red,g,b),families,changes);
      if(family){setFamily(family,hex);toast(`${family.name} sprayed ${hex}`)}else toast('No page colour there. Try text, a button or the background.');
    };
    el.addEventListener('spray',hit);return()=>el.removeEventListener('spray',hit);
  });
  const issues=useMemo(()=>contrastIssues(view?.pairs??[],families,JSON.parse(sent.current) as Change[]),[view]);
  const [grid,setGrid]=useState(false);
  const [compare,setCompare]=useState(false),comparing=compare&&!!view?.before;
  const usePalette=()=>{
    const {background,text,primary,accent}=siteTheme(palette),hues=[...new Set([primary,accent,...palette.map(s=>s.hex)])];let n=0;
    setChanges(families.map(f=>({from:f.hex,to:f.name.startsWith('Light')?background:f.name.startsWith('Dark')?text:hues[n++%hues.length]})));
  };
  const copyCss=async()=>{try{await navigator.clipboard.writeText(view!.css);toast.success('CSS variables copied',{description:`${view!.css.match(/^ {2}--/gm)?.length??0} variables, ready to paste into your stylesheet${issues.length?'. Some text is still hard to read.':''}`})}catch{toast.error('Clipboard unavailable')}};
  const click=(e:React.MouseEvent<HTMLImageElement>)=>{const r=e.currentTarget.getBoundingClientRect(),wide=wideOf(e.currentTarget);void act({action:'click',x:(e.clientX-r.left)/r.width*wide,y:(e.clientY-r.top)/r.width*wide},'Clicking…')};
  const off=!!busy||!view;
  return <section className="card preview" aria-label="Website preview" {...full.props}>
    <div className="preview-bar"><span className="preview-url mono">{view?.url??url}</span>
      {!tall&&<><button className="icon-button" disabled={off} aria-label="Scroll up" data-tip="Scroll up" onClick={()=>act({action:'scroll',up:true},'Scrolling…')}><ArrowUp size={16}/></button>
      <button className="icon-button" disabled={off} aria-label="Scroll down" data-tip="Scroll down" onClick={()=>act({action:'scroll'},'Scrolling…')}><ArrowDown size={16}/></button></>}
      <button className="button" disabled={off} onClick={async()=>{if(await act({action:'scheme',dark:!dark},'Switching…'))setDark(!dark)}}>{dark?<Sun size={15}/>:<Moon size={15}/>} {dark?'Light':'Dark'} device</button>
      <button className="button" data-tip="Lay an 8px grid over the page, with a stronger line every 64px" aria-pressed={grid} disabled={!view} onClick={()=>setGrid(!grid)}><Grid3x3 size={15}/> Grid</button>
      <button className="button primary" data-tip="List the colours of the site as it looks now, and check its contrast" disabled={off||!view?.colors.length} onClick={scanView}><ScanSearch size={15}/> Scan this view</button>
      {full.button}<button className="icon-button" aria-label="Close preview" data-tip="Close preview" onClick={onClose}><X size={16}/></button></div>
    <div className="preview-side">{!!view?.controls.length&&<div className="preview-controls" role="group" aria-label="Theme controls found on the page"><span>Found on the page</span>{view.controls.map(c=><button className="button" key={c} disabled={off} onClick={()=>act({action:'press',control:c},'Switching…')}>{c}</button>)}</div>}
    {families.length>0&&<div className="recolour" role="group" aria-label="Recolour the website">
      <div className="recolour-head"><p><strong>Recolour</strong> Change a colour, or spray the page with a can, and its shades follow.</p>
        <button className="button" data-tip="Repaint the site in your own palette" onClick={usePalette}>Use my palette</button>
        <button className="button" data-tip="Slide between the old colours and the new ones" aria-pressed={comparing} disabled={!view?.before} onClick={()=>setCompare(!compare)}><Columns2 size={15}/> Compare</button>
        <button className="button" disabled={!changes.length} onClick={()=>setChanges([])}>Reset</button>
        <button className="button primary" disabled={off||waiting||!view?.css} data-tip="Copy CSS that gives the real site these colours" onClick={copyCss}><Copy size={15}/> Copy CSS variables</button></div>
      <ul>{families.map(f=>{const to=changeFor(f)?.to??f.hex;return <li key={f.hex}><ColourPicker value={to} label={`Recolour ${f.name.toLowerCase()}`} onChange={hex=>setFamily(f,hex)}/>
        <div><strong>{f.name}</strong><Shades family={f} paint={hex=>recolour(hex,bases,changes)??hex}/></div>
        <input key={to} className="mono" defaultValue={to} aria-label={`${f.name} HEX`} spellCheck={false} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const hex=normalizeHex(e.target.value);if(hex)setFamily(f,hex);else e.target.value=to}}/></li>})}</ul>
      {issues.length>0&&<div className="issues" role="status"><strong>Hard to read now</strong><ul>{issues.map(i=><li key={i.text+i.background+i.sample}><span className="issue-sample" style={{color:recolour(i.text,bases,changes)??i.text,background:recolour(i.background,bases,changes)??i.background}}>{i.sample}</span><span>{i.ratio.toFixed(1)}:1, needs {i.need}:1</span>
        {i.fix&&<button className="button" disabled={off||waiting} onClick={()=>{const fix=i.fix!;setChanges(p=>p.map(c=>c.from===fix.from?fix:c))}}><i style={{background:i.fix.to}}/> Use {i.fix.to}</button>}</li>)}</ul></div>}
    </div>}</div>
    <Screen phone={device==='phone'} colours={palette.map(s=>s.hex)} image={view?.image??''} alt={`Current view of ${view?.url??url}`} before={comparing?view!.before:undefined} beforeAlt="The original colours" busy={busy} onTall={setTall} onClick={click}>{grid&&<span className="grid-lines" aria-hidden="true"/>}</Screen>
    <p className="preview-note" role="status">{busy||(view?'Click the page to use its own theme or palette switches, then recolour or scan it. It closes after 90 seconds without use.':'')}</p>
    {error&&<p className="error-message" role="alert">{error}</p>}
  </section>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CircleCheck, Copy, TriangleAlert, X } from 'lucide-react';
import { shownRatio, type Theme } from './audit';
import { contrastRatio, hexToOklab, normalizeHex, type Swatch } from './colorEngine';
import { ColourPicker, Switch } from './Controls';
import { groupSteps, outcome, passes, writeFixes, type Group, type Kind, type Plan, type Step } from './fix';
import { post, Screen, useFull } from './SitePreview';

type Pictures={id:string;url:string;before?:string;image:string};
type Tried=Pictures&{top:number;theme:Theme;missing:string[]};
const MOST=150; // what the service accepts at once
const NAMES:Record<Kind,string>={'text-contrast':'Text','placeholder-contrast':'Placeholder','field-edges':'Field edge','focus-contrast':'Focus ring'};
const ended=(e:unknown)=>e instanceof Error&&e.message.startsWith('This preview has ended');

/** The site before and after the fixes, in a browser on the server, with each fix open to change. The real site is not touched. */
export default function FixPreview({url,theme,name,steps,palette,onCopy,onClose}:{url:string;theme:Theme;name:string;steps:readonly Plan[];palette:readonly Swatch[];onCopy:(text:string,what:string)=>void;onClose:()=>void}){
  const [view,setView]=useState<Tried|null>(null),[result,setResult]=useState<ReturnType<typeof outcome>&{other:boolean}>(),[busy,setBusy]=useState(''),[error,setError]=useState(''),[tall,setTall]=useState(true),full=useFull();
  const groups=useMemo(()=>groupSteps(steps.slice(0,MOST)),[steps]),[picked,setPicked]=useState<Record<string,string>>({}),[off,setOff]=useState<readonly string[]>([]);
  const settled=groups.filter(g=>!off.includes(g.key)).map((g):Group=>({...g,hex:picked[g.key]??g.hex})),wanted:Step[]=settled.flatMap(g=>g.places.map(at=>({kind:g.kind,at,hex:g.hex}))),key=JSON.stringify(wanted);
  const phone=theme.viewport.width<1000; // the fixes were measured at that size
  const id=useRef(''),gone=useRef(false),tried=useRef('');
  useEffect(()=>{
    gone.current=false;
    const leave=()=>{if(id.current)void post('/api/preview',{id:id.current,action:'close'}).catch(()=>{});id.current=''};
    addEventListener('pagehide',leave);
    return()=>{gone.current=true;removeEventListener('pagehide',leave);leave()};
  },[]);
  const apply=async()=>{
    tried.current=key;setError('');setBusy(view?'Applying…':'Opening the website…');
    try{
      const lay=async():Promise<Tried>=>{
        if(!id.current){
          const open=await post<Pictures>('/api/preview',{url,view:phone?'phone':'desktop'});
          if(gone.current){void post('/api/preview',{id:open.id,action:'close'}).catch(()=>{});throw new Error('closed')}
          id.current=open.id;
        }
        return post<Tried>('/api/preview',{id:id.current,action:'fix',fixes:wanted,...theme.reach});
      };
      // The service closes a preview nobody has used for a while. Choosing takes longer than that, so it is opened again.
      const made=await lay().catch(e=>{if(!ended(e))throw e;id.current='';return lay()});if(gone.current)return;
      const light=(t:Theme)=>hexToOklab(t.canvas).L>=.6;
      setView(v=>({...made,before:made.before??v?.before}));setResult({...outcome(wanted,made.theme,made.missing),other:light(made.theme)!==light(theme)});
    }catch(e){if(!gone.current)setError(e instanceof Error&&e.message!=='Unknown preview action.'?e.message:'The scan service has to be updated before it can show fixes.')}
    finally{if(!gone.current)setBusy('')}
  };
  // A picker changes colour constantly, so this waits for a pause and for the last answer.
  const waiting=key!==tried.current&&wanted.length>0;
  useEffect(()=>{if(busy||!waiting)return;const timer=setTimeout(()=>void apply(),view?350:50);return()=>clearTimeout(timer)});
  const scroll=async(up:boolean)=>{setBusy('Scrolling…');setError('');try{const next=await post<Pictures>('/api/preview',{id:id.current,action:'scroll',up});setView(v=>v&&{...v,...next})}catch(e){setError(ended(e)?'The preview was closed after 90 seconds without use. Change a colour to open it again.':e instanceof Error?e.message:'The preview failed.')}finally{setBusy('')}};
  const own=useMemo(()=>[...new Set(theme.colors.map(c=>c.hex))],[theme]),pick=(g:Group,hex:string)=>setPicked(p=>({...p,[g.key]:hex}));
  const row=(g:Group)=>{
    const hex=picked[g.key]??g.hex,on=!off.includes(g.key),good=passes(hex,g.grounds),[against,need]=g.grounds.reduce((a,b)=>contrastRatio(hex,b[0])/b[1]<contrastRatio(hex,a[0])/a[1]?b:a);
    const offers=[[g.hex,'Suggested'] as const,...own.filter(c=>passes(c,g.grounds)).slice(0,4).map(c=>[c,'From the site'] as const),...palette.filter(s=>passes(s.hex,g.grounds)).map(s=>[s.hex,'From your palette'] as const)].filter(([c],i,all)=>all.findIndex(([o])=>o===c)===i);
    const label=`${NAMES[g.kind]} ${g.from}`;
    return <li key={g.key} data-off={!on||undefined}><div className="fix-row"><ColourPicker value={hex} label={`New colour for ${label.toLowerCase()}`} onChange={c=>pick(g,c)}/>
        <div><strong>{NAMES[g.kind]}</strong><span className="mono"><i className="dot" style={{background:g.from}}/> {g.from} to</span></div>
        <input key={hex} className="mono" defaultValue={hex} aria-label={`New HEX for ${label.toLowerCase()}`} spellCheck={false} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const c=normalizeHex(e.target.value);if(c)pick(g,c);else e.target.value=hex}}/>
        <Switch checked={on} aria-label={`Use this fix: ${label.toLowerCase()}`} onChange={()=>setOff(o=>on?[...o,g.key]:o.filter(k=>k!==g.key))}/></div>
      <div className="chips" role="group" aria-label={`Colours that pass for ${label.toLowerCase()}`}>{offers.map(([c,from])=><button key={c} type="button" className="chip" style={{background:c}} aria-pressed={c===hex} aria-label={`${from}: ${c}`} data-tip={`${from}, ${c}`} onClick={()=>pick(g,c)}/>)}</div>
      <p className="level">{good?<CircleCheck size={15} aria-hidden="true"/>:<TriangleAlert size={15} aria-hidden="true"/>}{good?'Passes':'Too weak'} <small>{shownRatio(contrastRatio(hex,against))}:1 on {against}, needs {need}</small></p>
      <p className="mono">{g.places.join(', ')}</p></li>;
  };
  const weak=settled.filter(g=>!passes(g.hex,g.grounds)).length,changed=off.length>0||Object.keys(picked).length>0;
  return <section className="card preview fix-preview" aria-label="Before and after the fixes" {...full.props}>
    <div className="preview-bar"><span className="preview-url mono">{view?.url??url}</span>
      {!tall&&<><button className="icon-button" disabled={!!busy||!view} aria-label="Scroll up" data-tip="Scroll up" onClick={()=>scroll(true)}><ArrowUp size={16}/></button>
      <button className="icon-button" disabled={!!busy||!view} aria-label="Scroll down" data-tip="Scroll down" onClick={()=>scroll(false)}><ArrowDown size={16}/></button></>}
      {full.button}<button className="icon-button" aria-label="Close before and after" data-tip="Close" onClick={onClose}><X size={16}/></button></div>
    <Screen phone={phone} colours={palette.map(s=>s.hex)} image={(wanted.length?view?.image:view?.before)??''} alt="The website with the fixes" before={view?.before} beforeAlt="The website as it is now" start={view?.top} busy={busy} onTall={setTall}/>
    <div className="preview-side fix-tools"><div className="fix-head"><p><strong>Settle the fixes</strong> {settled.length} of {groups.length} on{weak?`, ${weak} too weak`:''}</p><button className="button" disabled={!changed} onClick={()=>{setPicked({});setOff([])}}>Reset</button>
        <button className="button primary" disabled={!settled.length||waiting||!!busy} onClick={()=>onCopy(writeFixes(settled,theme,name,result?.still),'Settled fixes')}><Copy size={15}/> Copy settled fixes</button></div>
      <ul>{groups.map(row)}</ul></div>
    <div className="preview-note" role="status">{busy||(!wanted.length?<p>Every fix is off, so both sides are the same.</p>:result&&<>
      <p><strong>{result.worked} of {result.tried} {result.tried===1?'place':'places'} fixed.</strong> Scroll the page, and drag the line to compare. It is a still picture, so animations do not play. The real site is unchanged.</p>
      {result.still.length>0&&<p>Still hard to read: <span className="mono">{result.still.join(', ')}</span>.{weak?'':' A stronger rule in the site’s own CSS wins there, so change the colour in that rule.'}</p>}
      {result.missing>0&&<p>{result.missing} {result.missing===1?'place was':'places were'} not on the page this time.</p>}
      {result.other&&<p>The site opened in a different theme from the one that was scanned, so these fixes may not suit what you see.</p>}
      {steps.length>MOST&&<p>Only the first {MOST} of {steps.length} places are included here.</p>}</>)}
      {error&&<p className="error-message" role="alert">{error} <button className="underline-link" onClick={()=>void apply()}>Try again</button></p>}</div>
  </section>;
}

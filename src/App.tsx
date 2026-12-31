import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Check, Copy, Download, ExternalLink, Lock, LockOpen, Moon, Palette, ScanSearch, Shuffle, Sun, SwatchBook, Trash2 } from 'lucide-react';
import { contrastRatio, generatePalette, HARMONIES, normalizeHex, paletteCss, type Harmony, type Swatch } from './colorEngine';
import Deck, { inkOn } from './Deck';
import './style.css';

type Saved = { id:string; name:string; harmony:Harmony; base:string; colors:Swatch[]; createdAt:number };
type ScanResult = { url:string; colors:{hex:string;role:string;count?:number}[]; note?:string };
type Tab='generator'|'scanner'|'library';
const TABS=[{id:'generator',label:'Generator',icon:Palette},{id:'scanner',label:'Scanner',icon:ScanSearch},{id:'library',label:'Library',icon:SwatchBook}] as const;
const STORAGE_KEY='chromatic38-library-v2';
const initialBase='#2477F2';
const readSaved=():Saved[]=>{try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]')}catch{return []}};

export default function App(){
  const [tab,setTab]=useState<Tab>('generator');
  // index.html sets data-theme before first paint, so read it back instead of storage.
  const [theme,setTheme]=useState(document.documentElement.dataset.theme==='dark'?'dark':'light');
  const tabsRef=useRef<HTMLDivElement>(null);
  const toggleTheme=()=>{const next=theme==='dark'?'light':'dark';setTheme(next);document.documentElement.dataset.theme=next;try{localStorage.setItem('chromatic38-theme',next)}catch{/* storage blocked: theme lasts for this visit */}};
  const goTo=(id:Tab)=>{setTab(id);tabsRef.current?.scrollIntoView({block:'start'})};
  const onTabKey=(e:React.KeyboardEvent)=>{
    const i=TABS.findIndex(t=>t.id===tab);
    const next={ArrowRight:(i+1)%TABS.length,ArrowLeft:(i+TABS.length-1)%TABS.length,Home:0,End:TABS.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();setTab(TABS[next].id);document.getElementById(`tab-${TABS[next].id}`)?.focus();
  };
  const [base,setBase]=useState(initialBase); const [hexInput,setHexInput]=useState(initialBase);
  const [harmony,setHarmony]=useState<Harmony>('chromatic38'); const [size,setSize]=useState(5);
  const [locks,setLocks]=useState<Record<number,string>>({}); const [saved,setSaved]=useState<Saved[]>(readSaved);
  const [toast,setToast]=useState(''); const [scanUrl,setScanUrl]=useState('https://'); const [scanBusy,setScanBusy]=useState(false); const [scanError,setScanError]=useState(''); const [scanResult,setScanResult]=useState<ScanResult|null>(null);
  const [scanMode,setScanMode]=useState<'live'|'demo'>('live');
  const generated=useMemo(()=>generatePalette(base,harmony,size),[base,harmony,size]);
  const palette=generated.map((s,i)=>locks[i]?{...s,hex:locks[i]}:s);
  const notify=(s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),1800)};
  useEffect(()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify(saved))},[saved]);
  const applyBase=(v:string)=>{const normalized=normalizeHex(v);if(normalized){setBase(normalized);setHexInput(normalized);setLocks({})}};
  const copy=async(v:string)=>{try{await navigator.clipboard.writeText(v);notify(`${v} copied`)}catch{notify('Clipboard unavailable')}};
  const savePalette=()=>{const item:Saved={id:crypto.randomUUID(),name:`${HARMONIES.find(x=>x.id===harmony)?.name} · ${base}`,harmony,base,colors:palette,createdAt:Date.now()};setSaved(p=>[item,...p].slice(0,60));notify('Palette saved to your library')};
  const exportFile=(name:string,content:string,type:string)=>{const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)};
  const exportCss=()=>exportFile('chromatic-palette.css',paletteCss(palette),'text/css');
  const exportJson=()=>exportFile('chromatic-palette.json',JSON.stringify({base,harmony,colors:palette},null,2),'application/json');
  const generateRandom=()=>{const c='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0').toUpperCase();applyBase(c)};
  const runScan=async()=>{
    setScanError('');setScanResult(null);const url=scanUrl.trim();
    if(!/^https?:\/\/[a-z0-9.-]+(?::\d+)?(?:\/.*)?$/i.test(url)){setScanError('Enter a complete URL beginning with https://');return}
    if(scanMode==='demo'){setScanResult({url,colors:[{hex:'#2477F2',role:'Brand / link',count:18},{hex:'#172B4D',role:'Heading / text',count:14},{hex:'#F5F7FA',role:'Page background',count:12},{hex:'#FFFFFF',role:'Surface',count:9},{hex:'#20A879',role:'Accent / success',count:4}],note:'Sample results for preview only. Connect the secure scan API to analyse live websites.'});return}
    setScanBusy(true);try{const response=await fetch('/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});if(!response.ok)throw new Error((await response.json().catch(()=>null))?.message||`Scan failed (${response.status}).`);const data=await response.json() as ScanResult;if(!data.colors?.length)throw new Error('No usable colours were returned.');setScanResult(data)}catch(e){setScanError(e instanceof Error?e.message:'Unable to scan this website.');}finally{setScanBusy(false)}
  };
  const useScannedColor=(hex:string)=>{applyBase(hex);setHarmony('chromatic38');setTab('generator');notify(`Using ${hex} as the base colour`)};
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.code==='Space'&&!(e.target as Element).closest('input,textarea,select,button,a')){e.preventDefault();generateRandom()}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[]);
  const rule=HARMONIES.find(h=>h.id===harmony);
  const pickHarmony=(id:Harmony)=>{setHarmony(id);setLocks({})};
  const themeLabel=`Switch to ${theme==='dark'?'light':'dark'} theme`;
  return <>
    <a className="skip-link" href="#studio">Skip to the palette studio</a>
    <header className="topbar"><div className="wrap">
      <a className="brand" href="#top"><span className="brand-wheel" aria-hidden="true" style={{background:`conic-gradient(${palette.map((s,i)=>`${s.hex} ${i/palette.length*100}% ${(i+1)/palette.length*100}%`).join(',')})`}}/>Chromatic 38<span className="brand-dot" aria-hidden="true"/></a>
      <nav className="top-links" aria-label="Main">{TABS.map(t=><button className="underline-link" key={t.id} onClick={()=>goTo(t.id)}>{t.label}</button>)}</nav>
      <button className="icon-button outlined" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</button>
    </div></header>
    <main>
      <section className="hero halftone" id="top"><div className="wrap hero-grid">
        <div className="hero-copy">
          <div><h1>Make colour<br/>make sense<span className="accent">.</span></h1>
          <p>Build thoughtful palettes from a single colour, explore classic harmony rules, or discover the colours hiding in your website.</p>
          <div className="hero-actions"><button className="button primary large" onClick={()=>goTo('generator')}>Build a palette <ArrowRight size={17}/></button><button className="button large" onClick={()=>goTo('scanner')}>Scan a website</button><button className="underline-link strong" onClick={generateRandom}>Random colour</button></div></div>
          <div className="hero-rules" role="group" aria-label="Harmony rule">{HARMONIES.map(h=><button key={h.id} aria-pressed={h.id===harmony} onClick={()=>pickHarmony(h.id)}>#{h.name.replace(/ (.)/,(_,c:string)=>c.toUpperCase())}</button>)}</div>
        </div>
        <Deck palette={palette}/>
      </div></section>

      <div className="tabs" id="studio" ref={tabsRef}><div className="wrap"><div className="tablist" role="tablist" aria-label="Palette studio" onKeyDown={onTabKey}>{TABS.map(({id,label,icon:Icon})=><button key={id} id={`tab-${id}`} role="tab" aria-selected={tab===id} aria-controls="tab-panel" tabIndex={tab===id?0:-1} onClick={()=>setTab(id)}><Icon size={15}/>{label}{id==='library'&&<span className="count">{saved.length}</span>}</button>)}</div><span className="tabs-hint"><kbd>Space</kbd> random colour</span></div></div>

      <div className="wrap panel" id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab}>
      {tab==='generator'&&<>
        <div className="panel-heading"><div><h2>Start with one colour</h2><p>Choose a base, then select the colour relationship you want to explore.</p></div><button className="button" onClick={generateRandom}><Shuffle size={15}/> Random base</button></div>
        <div className="card controls">
          <div className="field"><label htmlFor="base-hex">Base colour</label><div className="input base-control"><input aria-label="Pick base colour" type="color" value={base} onChange={e=>applyBase(e.target.value)}/><input id="base-hex" type="text" spellCheck={false} value={hexInput} onChange={e=>{setHexInput(e.target.value);const v=normalizeHex(e.target.value);if(v){setBase(v);setLocks({})}}} onBlur={()=>setHexInput(base)}/><button className="icon-button" onClick={()=>copy(base)} aria-label="Copy base colour" title="Copy base colour"><Copy size={15}/></button></div></div>
          <div className="field"><label htmlFor="harmony">Harmony rule</label><select id="harmony" className="input" value={harmony} onChange={e=>pickHarmony(e.target.value as Harmony)}>{HARMONIES.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></div>
          <div className="field"><label htmlFor="size">Palette size</label><select id="size" className="input" value={harmony==='chromatic38'?4:size} disabled={harmony==='chromatic38'} title={harmony==='chromatic38'?'Chromatic 38 always gives four colours':undefined} onChange={e=>setSize(Number(e.target.value))}>{[3,4,5,6,8].map(n=><option key={n} value={n}>{n} colours</option>)}</select></div>
          <p className="rule-note"><strong>{rule?.name}</strong> {rule?.description}</p>
        </div>
        <div className="swatch-grid" style={{'--swatch-count':palette.length} as React.CSSProperties}>{palette.map((s,i)=><article className="card swatch-card" key={`${harmony}-${i}`}><button className="swatch" style={{background:s.hex,color:inkOn(s.hex)}} onClick={()=>copy(s.hex)} aria-label={`Copy ${s.role} ${s.hex}`}><span className="swatch-copy"><Copy size={14}/> Copy</span></button><div className="swatch-details"><div><h3>{s.role}</h3><span className="mono">{s.hex}</span></div><button className="icon-button" aria-pressed={!!locks[i]} aria-label={`${locks[i]?'Unlock':'Lock'} ${s.role}`} title={locks[i]?'Unlock colour':'Lock colour'} onClick={()=>setLocks(p=>{const n={...p};if(n[i])delete n[i];else n[i]=s.hex;return n})}>{locks[i]?<Lock size={15}/>:<LockOpen size={15}/>}</button></div><p className="contrast-note mono">{contrastRatio(s.hex,'#FFFFFF').toFixed(2)}:1 on white</p></article>)}</div>
        <div className="button-row"><button className="button primary" onClick={savePalette}><Check size={15}/> Save palette</button><button className="button" onClick={exportCss}><Download size={15}/> Export CSS</button><button className="button" onClick={exportJson}><Download size={15}/> Export JSON</button></div>
      </>}
      {tab==='scanner'&&<>
        <div className="panel-heading"><div><h2>Find the colours in a website</h2><p>Scan a public website to identify its visual colour system and turn it into a reusable palette.</p></div></div>
        <div className="card scan-form"><label htmlFor="scan-url">Website URL</label><div className="url-field"><div className="input"><ExternalLink size={16}/><input id="scan-url" type="url" value={scanUrl} onChange={e=>setScanUrl(e.target.value)} onKeyDown={e=>e.key==='Enter'&&runScan()} placeholder="https://yourwebsite.com"/></div><button className="button primary" onClick={runScan} disabled={scanBusy}><ScanSearch size={15}/> {scanBusy?'Scanning…':'Scan website'}</button></div><div className="scan-options"><span>Public websites only. Live scans need the server-side scanner.</span><label><input type="checkbox" checked={scanMode==='demo'} onChange={e=>setScanMode(e.target.checked?'demo':'live')}/> Preview with sample data</label></div>{scanError&&<p className="error-message" role="alert">{scanError}</p>}</div>
        {scanResult&&<section className="scan-results"><div className="results-heading"><h3>{scanResult.url}</h3><span className="mono">{scanResult.colors.length} colours</span></div>{scanResult.note&&<p className="demo-note">{scanResult.note}</p>}<div className="extracted-grid">{scanResult.colors.map((c,i)=><article className="card extracted-card" key={`${c.hex}-${i}`}><button className="extracted-swatch" style={{background:c.hex,color:inkOn(c.hex)}} onClick={()=>copy(c.hex)} aria-label={`Copy ${c.hex}`}><Copy size={15}/></button><div><strong>{c.role}</strong><span className="mono">{c.hex}</span></div><button className="underline-link strong" onClick={()=>useScannedColor(c.hex)}>Use as base</button></article>)}</div><button className="button primary" onClick={()=>{const colors=scanResult.colors.map(c=>({role:c.role,hex:c.hex}));const item:Saved={id:crypto.randomUUID(),name:`Website scan · ${scanResult.url}`,harmony:'chromatic38',base:colors[0]?.hex||base,colors,createdAt:Date.now()};setSaved(p=>[item,...p]);notify('Extracted colours saved')}}><Check size={15}/> Save extracted colours</button></section>}
        <dl className="scan-explainer"><div><dt>What gets extracted?</dt><dd>Brand colours, backgrounds, text, buttons, borders, gradients and repeated UI colours.</dd></div><div><dt>What happens next?</dt><dd>Choose any detected colour as a base, then generate alternatives with any harmony rule.</dd></div></dl>
      </>}
      {tab==='library'&&<>
        <div className="panel-heading"><div><h2>Saved for later</h2><p>Your palettes are stored locally in this browser.</p></div><span className="mono">{saved.length} / 60</span></div>
        {saved.length===0?<div className="empty-state"><h3>No saved palettes yet</h3><p>Save a generated palette or website scan to build your collection.</p><button className="button primary" onClick={()=>setTab('generator')}>Build a palette <ArrowRight size={15}/></button></div>:<div className="library-grid">{saved.map(item=><article className="card library-card" key={item.id}><div className="library-swatches">{item.colors.map((c,i)=><button key={i} style={{background:c.hex,outlineColor:inkOn(c.hex)}} aria-label={`Copy ${c.role} ${c.hex}`} title={`${c.role} ${c.hex}`} onClick={()=>copy(c.hex)}/>)}</div><div className="library-meta"><div><h3>{item.name}</h3><span className="mono">{HARMONIES.find(h=>h.id===item.harmony)?.name||'Website extraction'} · {new Date(item.createdAt).toLocaleDateString()}</span></div><button className="icon-button" aria-label={`Delete ${item.name}`} title="Delete palette" onClick={()=>setSaved(p=>p.filter(x=>x.id!==item.id))}><Trash2 size={15}/></button></div><button className="underline-link strong" onClick={()=>{applyBase(item.base);setHarmony(item.harmony);setTab('generator')}}>Open in generator</button></article>)}</div>}
      </>}
      </div>

      <section className="method"><div className="wrap method-grid"><div><h2>Good palettes aren't guesswork<span className="accent">.</span></h2><p className="editorial">Harmony rules describe relationships between hues. They give you a reliable starting point; your eye and accessibility checks finish the job.</p></div><dl>{HARMONIES.map(h=><div key={h.id}><dt>{h.name}</dt><dd>{h.description}</dd></div>)}</dl></div></section>
    </main>
    <footer className="footer"><div className="wrap">
      <div className="footer-main"><p className="footer-name">Chromatic 38<span className="accent">.</span></p><ul>{TABS.map(t=><li key={t.id}><button className="underline-link" onClick={()=>goTo(t.id)}>{t.label}</button></li>)}</ul></div>
      <div className="footer-end mono"><span>Made for the love of colour.</span><div><button onClick={toggleTheme}>{theme==='dark'?'Light':'Dark'}</button><button onClick={()=>window.scrollTo({top:0})}><ArrowUp size={12}/> Top</button></div></div>
    </div></footer>
    <div role="status">{toast&&<div className="toast"><Check size={15}/>{toast}</div>}</div>
  </>
}

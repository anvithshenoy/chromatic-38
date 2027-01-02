import { useCallback, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router';
import { Toaster, toast } from 'sonner';
import { AnimatePresence, motion, MotionConfig, useMotionValueEvent, useScroll } from 'motion/react';
import { ArrowUp, Brush, Check, Copy, Download, ExternalLink, Link as LinkIcon, Lock, LockOpen, Monitor, Moon, ScanSearch, Shuffle, Smartphone, Sun, Trash2, Undo2 } from 'lucide-react';
import { contrastRatio, generatePalette, groupShades, HARMONIES, inkOn, interfaceTone, normalizeHex, decodeRecipe, describePalette, encodeRecipe, isNeutral, recipeFor, EXPORTS, exportPalette, toneCss, type ExportFormat, type Harmony, type Placed, type Recipe, type Swatch } from './colorEngine';
import Sampler from './Sampler';
import Spray, { Graffiti, PaintLayer, Sprayed, Tag, type Tool } from './Spray';
import { sprayScreen } from './paint';
import SitePreview, { type Device, post, Shades, type ScanResult } from './SitePreview';
import Hero, { Curtain } from './Hero';
import { ColourPicker, EASE, Loader, Select, Switch, Tabs } from './Controls';
import { duration } from './duration';
import CheckSection from './Check';
import Guard from './Guard';
import Photo from './Photo';
import Tips from './Tip';
import Compare from './Compare';
import Wheel, { Dna, Personality } from './Wheel';
import { shotLength } from './shot';
import { readRules } from './audit';
import './style.css';

const Audit=lazy(()=>import('./Audit')),RulePicker=lazy(()=>import('./Audit').then(m=>({default:m.RulePicker}))),Art=lazy(()=>import('./Art')),Tools=lazy(()=>import('./Tools'));
type Saved = { id:string; name:string; harmony:Harmony; base:string; colors:Swatch[]; createdAt:number; tools?:string; scan?:true };
/** Scans saved before they were marked are known by the name they were given. */
const isScan=(s:Saved)=>s.scan||s.name.startsWith('Website scan');
const PAGES=[{path:'/',label:'Generator'},{path:'/art',label:'Art'},{path:'/tools',label:'Tools'},{path:'/scanner',label:'Scanner'},{path:'/library',label:'Library'}] as const;
const STORAGE_KEY='chromatic38-library-v2';
const FALLBACK:Recipe={base:'#2477F2',harmony:'chromatic38',size:5,locks:{}},PALETTE_KEY='chromatic38-palette',RULES_KEY='chromatic38-audit-rules';
/** The palette in the link, or else the last one used here. */
const readRecipe=()=>{try{return decodeRecipe(location.search)??decodeRecipe(localStorage.getItem(PALETTE_KEY)??'')??FALLBACK}catch{return FALLBACK}};
const spring={type:'spring',duration:.6,bounce:.14} as const;
const readSaved=():Saved[]=>{try{const list:unknown=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');return Array.isArray(list)?list.filter((p):p is Saved=>!!p&&typeof p.id==='string'&&Array.isArray(p.colors)&&p.colors.length>0&&p.colors.every((c:Partial<Swatch>|null)=>typeof c?.hex==='string'&&normalizeHex(c.hex)&&typeof c.role==='string')):[]}catch{return []}};

export default function App(){
  const navigate=useNavigate(),location=useLocation(),arrival=useNavigationType();
  const main=useRef<HTMLElement>(null);
  const {scrollY}=useScroll(),[pastHero,setPastHero]=useState(false);
  useMotionValueEvent(scrollY,'change',y=>setPastHero(y>shotLength()+innerHeight-80));
  const overHero=location.pathname==='/'&&!pastHero;
  const [held,setHeld]=useState<number|null>(null),tool=useRef<Tool>({x:0,y:0,down:false});
  const openStudio=()=>navigate('/#studio');
  useEffect(()=>{
    const page=PAGES.find(p=>p.path===location.pathname);
    document.title=page&&page.path!=='/'?`${page.label} · Chromatic 38`:'Chromatic 38: one colour, a whole palette';
    if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
    else if(arrival!=='POP')window.scrollTo({top:0,behavior:'instant'});
    if(arrival!=='POP')main.current?.focus({preventScroll:true});
  },[location,arrival]);
  // index.html sets data-theme before first paint, so read it back instead of storage.
  const [theme,setTheme]=useState(document.documentElement.dataset.theme==='dark'?'dark':'light');
  const applyTheme=(next:'light'|'dark')=>{setTheme(next);
    // Everything changes in one frame. Otherwise each part fades at its own speed, chasing colours that are fading too.
    const root=document.documentElement;root.dataset.switching='';root.dataset.theme=next;void document.body.offsetHeight;delete root.dataset.switching;
    try{localStorage.setItem('chromatic38-theme',next)}catch{/* storage blocked: theme lasts for this visit */}};
  const toggleTheme=()=>{const next=theme==='dark'?'light':'dark';
    if(graffiti&&!matchMedia('(prefers-reduced-motion: reduce)').matches)sprayScreen(interfaceTone(palette,next).bg,()=>applyTheme(next));else applyTheme(next)};
  const [graffiti,setGraffiti]=useState(document.documentElement.dataset.look==='graffiti');
  const toggleLook=()=>{const next=graffiti?'clean':'graffiti';setGraffiti(!graffiti);document.documentElement.dataset.look=next;try{localStorage.setItem('chromatic38-look',next)}catch{/* storage blocked: lasts for this visit */}};
  const [first]=useState(readRecipe),[base,setBase]=useState(first.base); const [hexInput,setHexInput]=useState(first.base);
  const [harmony,setHarmony]=useState<Harmony>(first.harmony); const [size,setSize]=useState(first.size);
  const [locks,setLocks]=useState<Record<number,string>>(first.locks); const [saved,setSaved]=useState<Saved[]>(readSaved);
  const [compared,setCompared]=useState<string[]>([]),pair=compared.flatMap(id=>saved.filter(p=>p.id===id));
  const [placed,setPlaced]=useState<Placed>(first.placed??{}),[copied,setCopied]=useState('');
  const [scanUrl,setScanUrl]=useState(''); const [scanBusy,setScanBusy]=useState(false); const [scanError,setScanError]=useState(''); const [scanResult,setScanResult]=useState<ScanResult|null>(null);
  const [site,setSite]=useState(''),[siteTab,setSiteTab]=useState<'report'|'preview'>('report'),[previewed,setPreviewed]=useState(false),[device,setDevice]=useState<Device>(()=>innerWidth<700?'phone':'desktop');
  const [rules,setRules]=useState(()=>{try{return readRules(localStorage.getItem(RULES_KEY))}catch{return readRules(null)}});
  const pickRules=(next:string[])=>{setRules(next);try{localStorage.setItem(RULES_KEY,JSON.stringify(next))}catch{/* storage blocked: lasts for this visit */}};
  const [scanMode,setScanMode]=useState<'live'|'demo'>('live');
  // Layout ids of the swatches a palette was opened from, so they morph into the generator's.
  const [carried,setCarried]=useState<string[]>([]);
  const generated=useMemo(()=>generatePalette(base,harmony,size),[base,harmony,size]);
  const palette=generated.map((s,i)=>locks[i]?{...s,hex:locks[i]}:s);
  const notify=(s:string)=>{toast(s)};
  useEffect(()=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(saved))}catch{if(saved.length)toast.error('This browser is blocking storage, so saved palettes will be lost on reload.')}},[saved]);
  // A new base replaces the first swatch, so only that lock gives way. The other locks are kept.
  const applyBase=(v:string)=>{const normalized=normalizeHex(v);if(normalized){setBase(normalized);setHexInput(normalized);setLocks(({0:_,...rest})=>rest)}};
  const loadRecipe=(r:Recipe)=>{setBase(r.base);setHexInput(r.base);setHarmony(r.harmony);setSize(r.size);setLocks(r.locks);setPlaced(r.placed??{})};
  const lock=(i:number,hex:string)=>setLocks(p=>({...p,[i]:hex}));
  const copy=async(v:string)=>{try{await navigator.clipboard.writeText(v);notify(`${v} copied`)}catch{notify('Clipboard unavailable')}};
  const savePalette=(tools?:string)=>{const item:Saved={id:crypto.randomUUID(),name:describePalette(palette.map(c=>c.hex)).name,harmony,base,colors:palette,createdAt:Date.now(),...(tools?{tools}:{})};setSaved(p=>[item,...p].slice(0,60));if(tools)toast.success('Setup saved to your library',{description:'Give it a name there, so you can find it again.'});else notify('Palette saved to your library')};
  const exportFile=(name:string,content:string,type:string)=>{const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)};
  const recipe:Recipe={base,harmony,size,locks,placed},link=encodeRecipe(recipe);
  // Every palette you have had, so nothing is lost to one press of Space.
  const past=useRef<string[]>([link]),[steps,setSteps]=useState(0);
  const back=()=>{
    if(past.current[past.current.length-1]===link)past.current.pop(); // a change newer than the last pause is not in the list yet
    const before=decodeRecipe(past.current[past.current.length-1]??'');if(before)loadRecipe(before);
  };
  // Kept in the address, so a reload or a copied address brings the palette back. Paused, because Safari limits how often it may change.
  useEffect(()=>{
    try{localStorage.setItem(PALETTE_KEY,link)}catch{/* storage blocked: the address still has it */}
    const timer=setTimeout(()=>{
      const list=past.current;if(list[list.length-1]!==link)list.push(link);if(list.length>100)list.shift();setSteps(list.length-1);
      if(location.pathname==='/'&&(window.location.search||link!==encodeRecipe(FALLBACK)))history.replaceState(history.state,'',`/?${link}${window.location.hash}`);
    },300);
    return()=>clearTimeout(timer);
  },[link,location]);
  const share=async()=>{try{await navigator.clipboard.writeText(`${window.location.origin}/?${link}#studio`);toast.success('Link copied',{description:'It opens this exact palette.'})}catch{notify('Clipboard unavailable')}};
  const [format,setFormat]=useState<ExportFormat>('css'),exported=()=>exportPalette(format,palette,recipe);
  const copyExport=async()=>{try{await navigator.clipboard.writeText(exported());toast.success(`${EXPORTS.find(f=>f.value===format)!.label} copied`)}catch{notify('Clipboard unavailable')}};
  const download=()=>{const file=EXPORTS.find(f=>f.value===format)!.file;exportFile(file,exported(),file.endsWith('json')?'application/json':'text/css')};
  const generateRandom=()=>{
    const c='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0').toUpperCase();
    // A locked base stays, so the rule changes instead. With everything locked there is nothing left to change but the locks.
    const open=palette.some((_,i)=>!locks[i]);if(!open)setLocks({});
    if(open&&locks[0]){const rest=HARMONIES.filter(h=>h.id!==harmony&&h.id!=='chromatic38');setHarmony(rest[Math.floor(Math.random()*rest.length)].id);return}
    applyBase(c);
  };
  const readUrl=()=>{
    const typed=scanUrl.trim(),url=/^[a-z][a-z\d+.-]*:\/\//i.test(typed)?typed:`https://${typed}`;
    if(typed&&URL.canParse(url)&&/^https?:/i.test(url))return url;
    setScanError('Enter a website address, such as example.com');
  };
  // The preview opens a browser on the server, so it starts only when its tab is first chosen. After that both tabs keep what was done in them.
  const pickTab=(to:'report'|'preview')=>{setSiteTab(to);if(to==='preview')setPreviewed(true)};
  // Scans of this site by window size, so that going back to one needs no second scan.
  const scans=useRef(new Map<Device,Promise<ScanResult&{took:number}>>()),latest=useRef(0),[took,setTook]=useState<number|null>(null);
  const showScan=async(url:string,at:Device)=>{
    const turn=++latest.current,start=Date.now();setScanError('');setScanResult(null);setTook(null);setScanBusy(true);
    const kept=scans.current,made=kept.get(at)??post<ScanResult>('/api/scan',{url,view:at}).then(data=>{if(!data.colors?.length)throw new Error('No usable colours were returned.');return {...data,took:(Date.now()-start)/1000}});
    kept.set(at,made);
    try{const data=await made;if(turn===latest.current){setScanResult(data);setTook(data.took)}}
    catch(e){kept.delete(at);if(turn===latest.current)setScanError(e instanceof Error?e.message:'Unable to scan this website.')}
    finally{if(turn===latest.current)setScanBusy(false)}
  };
  const runScan=async()=>{
    setScanError('');setScanResult(null);const url=readUrl();if(!url)return;setSite(scanMode==='demo'?'':url);setSiteTab('report');setPreviewed(false);scans.current=new Map();
    if(scanMode==='demo'){latest.current++;setScanBusy(false);setTook(null);setScanResult({url,colors:[{hex:'#2477F2',role:'Brand / link',count:18},{hex:'#172B4D',role:'Heading / text',count:14},{hex:'#F5F7FA',role:'Page background',count:12},{hex:'#FFFFFF',role:'Surface',count:9},{hex:'#20A879',role:'Accent / success',count:4}],note:'Sample results for preview only. Turn off sample data to scan the live website.'});return}
    await showScan(url,device);
  };
  // On a phone the results start below the screen, so the page moves down to show that something is happening.
  const intoView=useCallback((el:HTMLElement|null)=>el?.scrollIntoView({block:'nearest'}),[]);
  const pickDevice=(to:Device)=>{if(to===device)return;setDevice(to);if(site){setPreviewed(siteTab==='preview');void showScan(site,to)}};
  const scanned=useMemo(()=>groupShades(scanResult?.colors??[]),[scanResult]);
  const useScannedColor=(hex:string,index:number)=>{setLocks({});applyBase(hex);setCarried([`scan-${index}`]);setHarmony('chromatic38');openStudio();notify(`Using ${hex} as the base colour`)};
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.code==='Space'&&!(e.target as Element).closest('input,textarea,button,a,[role=slider]')){e.preventDefault();generateRandom()}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)});
  const rule=HARMONIES.find(h=>h.id===harmony);
  const pickHarmony=(id:Harmony)=>{setHarmony(id);if(palette.every((_,i)=>locks[i]))setLocks({})}; // locks are kept, unless they would stop the rule from changing anything
  const copySwatch=(i:number,hex:string)=>{void copy(hex);setCopied(`${i}`);setTimeout(()=>setCopied(c=>c===`${i}`?'':c),1100)};
  const themeLabel=`Switch to ${theme==='dark'?'light':'dark'} theme`;
  const tag=(text:string,i:number)=><Tag colour={palette[i%palette.length].hex} index={i%palette.length}>{text}</Tag>;
  return <Graffiti.Provider value={graffiti}><MotionConfig reducedMotion="user">
    <style>{toneCss(palette)}</style>
    <a className="skip-link" href="#studio">Skip to the palette studio</a>
    <header className="topbar" data-over-hero={overHero||undefined}><div className="wrap">
      <Link className="brand" to="/" aria-label="Chromatic 38 home"><span className="brand-wheel" aria-hidden="true" style={{background:`conic-gradient(${palette.map((s,i)=>`${s.hex} ${i/palette.length*100}% ${(i+1)/palette.length*100}%`).join(',')})`}}/>Chromatic 38</Link>
      <nav className="top-links" aria-label="Main">{PAGES.map(p=><NavLink key={p.path} to={p.path} end>{({isActive})=><>{isActive&&<motion.span className="tab-mark" layoutId="tab-mark" transition={spring}/>}{p.label}{p.path==='/library'&&saved.length>0&&<span className="count">{saved.length}</span>}</>}</NavLink>)}</nav>
      <button className="icon-button outlined look-toggle" onClick={toggleLook} aria-pressed={graffiti} aria-label="Graffiti mode" data-tip={graffiti?'Switch to the clean look':'Spray the site onto a brick wall'}><Brush size={16}/></button>
      <button className="icon-button outlined" onClick={toggleTheme} aria-label={themeLabel} data-tip={themeLabel}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</button>
    </div></header>
    <main ref={main} tabIndex={-1}><Routes>
      <Route path="/" element={<>
      <Hero palette={palette} harmony={harmony} held={held===null?null:held%palette.length} onTake={(i,x,y)=>{Object.assign(tool.current,{x,y});setHeld(i)}} onPick={pickHarmony} onCopy={copy} onBuild={openStudio}/>
      <Curtain>
      <div className="wrap panel" id="studio">
        <div className="panel-heading"><div><h2>{tag('Start with one colour',0)}</h2><p>Pick a colour you like, then a rule for the colours that go with it. Click a swatch to copy it.</p></div><div className="studio-tools"><button className="button" onClick={generateRandom} data-tip="Try a random base colour. Locked colours stay. (Space)"><Shuffle size={15}/> Random</button><button className="button" data-tip="Go back to the palette you had before" onClick={back} disabled={!steps}><Undo2 size={15}/> Previous</button><Photo count={harmony==='chromatic38'?5:size} onColours={colors=>loadRecipe({...recipeFor(colors),placed})}/></div></div>
        <div className="card controls">
          <div className="field"><label htmlFor="base-hex">Base colour</label><div className="input base-control"><ColourPicker value={base} onChange={applyBase}/><input id="base-hex" type="text" spellCheck={false} value={hexInput} onChange={e=>{setHexInput(e.target.value);const v=normalizeHex(e.target.value);if(v){applyBase(v);setHexInput(e.target.value)}}} onBlur={()=>setHexInput(base)}/><button className="icon-button" onClick={()=>copy(base)} aria-label="Copy base colour" data-tip="Copy this HEX code"><Copy size={15}/></button></div></div>
          <Select label="Harmony rule" help="This decides which colours join your base. Each rule picks them from set places on the colour wheel." value={harmony} options={HARMONIES.map(h=>({value:h.id,label:h.name}))} onChange={pickHarmony}/>
          <Select label="Palette size" help="How many colours you get. Extra ones are lighter or darker versions, so they still match." value={harmony==='chromatic38'?4:size} options={[3,4,5,6,8].map(n=>({value:n,label:`${n} colours`}))} onChange={setSize} disabled={harmony==='chromatic38'} hint={harmony==='chromatic38'?'Chromatic 38 always gives four colours':undefined}/>
          <p className="rule-note"><strong>{rule?.name}</strong> {rule?.description}{isNeutral(base)&&' This base has no hue, so the steps differ in lightness instead.'}</p>
        </div>
        <div className="swatch-grid" style={{'--swatch-count':palette.length} as React.CSSProperties}><AnimatePresence initial={false} mode="popLayout">{palette.map((s,i)=><motion.article layout transition={spring} initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.9}} className="swatch-card" key={i}><motion.button className="swatch" layoutId={carried[i]??`swatch-${i}`} transition={spring} initial={false} animate={{backgroundColor:graffiti?`${s.hex}00`:s.hex,borderRadius:locks[i]?72:14}} style={{color:inkOn(s.hex)}} onClick={()=>copySwatch(i,s.hex)} aria-label={`Copy ${s.role} ${s.hex}`}><Sprayed colour={s.hex} index={i}/><motion.span className="swatch-copy" initial={false} animate={{scale:copied===`${i}`?1.12:1}} transition={{type:'spring',duration:.3,bounce:.2}}>{copied===`${i}`?<><Check size={14}/> Copied</>:<><Copy size={14}/> Copy</>}</motion.span></motion.button><div className="swatch-details"><div><h3>{s.role}</h3><span className="mono">{s.hex}</span></div><button className="icon-button" aria-pressed={!!locks[i]} aria-label={`${locks[i]?'Unlock':'Lock'} ${s.role}`} data-tip={locks[i]?'Unlock, so new palettes can change it':'Lock, so new palettes leave it alone'} onClick={()=>setLocks(p=>{const n={...p};if(n[i])delete n[i];else n[i]=s.hex;return n})}>{locks[i]?<Lock size={15}/>:<LockOpen size={15}/>}</button></div><p className="contrast-note mono">{contrastRatio(s.hex,'#FFFFFF').toFixed(2)}:1 on white</p></motion.article>)}</AnimatePresence></div>
        <Personality palette={palette}/>
        <div className="button-row studio-actions"><button className="button primary" data-tip="Keep it in this browser's library" onClick={()=>savePalette()}><Check size={15}/> Save palette</button><button className="button" data-tip="Copy a link that opens this exact palette" onClick={share}><LinkIcon size={15}/> Copy link</button>{Object.keys(locks).length>0&&<button className="button" onClick={()=>setLocks({})}><LockOpen size={15}/> Unlock all</button>}
          <div className="export"><Select label="Export as" help={EXPORTS.find(f=>f.value===format)!.about} value={format} options={EXPORTS} onChange={setFormat}/><button className="button" onClick={copyExport}><Copy size={15}/> Copy</button><button className="button" onClick={download}><Download size={15}/> Download</button></div></div>
      </div>
      <section className="bend"><div className="wrap"><div className="panel-heading"><div><h2>{tag('Bend it by hand',1)}</h2><p>Drag the large dot to turn the whole palette. Drag any other to move just that colour and lock it there.</p></div></div>
        <Wheel palette={palette} onBase={applyBase} onLock={lock} onCopy={copy}/></div></section>
      <Sampler palette={palette} placed={placed} onPlace={setPlaced} scanned={scanResult?.colors}/>
      <CheckSection palette={palette} onLock={(i,hex)=>{if(i===0)applyBase(hex);else lock(i,hex);toast.success('Colour fixed and locked')}}/>
      <section className="method"><div className="wrap method-grid"><div><h2>{tag("Good palettes aren't guesswork",2)}</h2><p className="lede">Harmony rules describe relationships between hues. Start there, then trust your eye and check the contrast.</p></div><dl>{HARMONIES.map((h,i)=><div key={h.id}><dt>{tag(h.name,i)}</dt><dd>{h.description}{h.id==='chromatic38'&&<> The idea comes from <a href="https://www.instagram.com/reel/DhkqEjlI1SG/" target="_blank" rel="noreferrer">a reel by @designwithbr</a>.</>}</dd></div>)}</dl></div></section>
      </Curtain>
      </>}/>
      <Route path="/art" element={<Guard fallback={<div className="wrap panel"><p>This page could not be loaded. Reload to try again.</p></div>}><Suspense fallback={<div className="wrap panel art-wait"/>}><Art palette={palette} onRandom={generateRandom}/></Suspense></Guard>}/>
      <Route path="/tools" element={<Guard fallback={<div className="wrap panel"><p>This page could not be loaded. Reload to try again.</p></div>}><Suspense fallback={<div className="wrap panel art-wait"/>}><Tools palette={palette} link={link} onSave={exportFile} onKeep={savePalette}/></Suspense></Guard>}/>
      <Route path="/scanner" element={<>
      <div className="wrap panel">
        <div className="panel-heading"><div><h1>{tag('Find the colours in a website',0)}</h1><p>Enter a public web address. You get the colours the site uses, what each one is for and where they are hard to read, plus a light theme to try.</p></div></div>
        <div className="card scan-form"><label htmlFor="scan-url">Website URL</label><div className="url-field"><div className="input"><ExternalLink size={16}/><input id="scan-url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={scanUrl} onChange={e=>setScanUrl(e.target.value)} onKeyDown={e=>e.key==='Enter'&&runScan()} placeholder="yourwebsite.com"/></div><button className="button primary" onClick={runScan} disabled={scanBusy}><ScanSearch size={15}/> {scanBusy?'Scanning…':'Scan website'}</button></div><div className="scan-options"><div className="scan-size"><Tabs id="size-mark" label="Window size" options={[['desktop','Desktop','Open the site in a window 1280 wide'],['phone','Phone','Open the site as a phone 390 wide would']] as const} value={device} onChange={pickDevice} icon={v=>v==='phone'?<Smartphone size={15}/>:<Monitor size={15}/>}/><span>Public websites only.</span></div><label><Switch checked={scanMode==='demo'} onChange={e=>setScanMode(e.target.checked?'demo':'live')}/> Preview with sample data</label></div><Guard fallback={null}><Suspense fallback={null}><RulePicker chosen={rules} onChange={pickRules} scan={scanResult}/></Suspense></Guard>{scanError&&<p className="error-message" role="alert">{scanError}</p>}</div>
        {site&&<div className="site-tabs"><Tabs id="site-mark" label="What to see of the website" options={[['report','Report','Its colours, what is hard to read, and fixes to try'],['preview','Live preview','Use the site, switch its theme and try your palette on it']] as const} value={siteTab} onChange={pickTab}/></div>}
        {site&&previewed&&<div hidden={siteTab!=='preview'}><SitePreview key={`${device}${site}`} device={device} palette={palette} url={site} onScan={r=>{setScanResult(r);setSiteTab('report')}} onClose={()=>{setPreviewed(false);setSiteTab('report')}}/></div>}
        <div hidden={!!site&&siteTab!=='report'}>{site&&scanBusy&&<motion.div ref={intoView} className="card scan-loading" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.22,ease:EASE}}><Loader key={device} title={`Scanning ${new URL(site).hostname} ${device==='phone'?'as a phone':'on a desktop'}…`} colours={palette.map(s=>s.hex)}/></motion.div>}{site&&!scanBusy&&!scanResult&&<p className="audit-note">There is no report, because the scan did not finish. The live preview may still open.</p>}
        <p className="scan-done" role="status">{scanResult&&took!==null&&<><svg viewBox="0 0 16 16" aria-hidden="true"><motion.path d="M3 8.5 6.5 12 13 4.5" initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:.35,delay:.1,ease:EASE}}/></svg> Scan complete in {duration(Math.max(1,took))}</>}</p>
        {scanResult&&<section className="scan-results"><div className="results-heading"><h3>{scanResult.url.replace(/^https?:\/\/|\/$/g,'')}</h3><span className="mono">{scanResult.colors.length} shades of {scanned.length} colours</span></div>{scanResult.note&&<p className="demo-note">{scanResult.note}</p>}<div className="extracted-grid">{scanned.map((c,i)=><motion.article className="card extracted-card" key={`${scanResult.scannedAt}${c.hex}-${i}`} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.3,ease:EASE,delay:Math.min(i,8)*.04}}><motion.button className="extracted-swatch" layoutId={`scan-${i}`} transition={spring} style={{backgroundColor:c.hex,borderRadius:10,color:inkOn(c.hex)}} onClick={()=>copy(c.hex)} aria-label={`Copy ${c.hex}`}><Copy size={15}/></motion.button><div><strong>{c.name}</strong><span className="mono">{c.hex} · {c.shades.find(s=>s.hex===c.hex)?.role}</span><Shades family={c}/></div><button className="underline-link strong" onClick={()=>useScannedColor(c.hex,i)}>Use as base</button></motion.article>)}</div><button className="button primary" onClick={()=>{const colors=scanResult.colors.map(c=>({role:c.role,hex:c.hex}));const item:Saved={scan:true,id:crypto.randomUUID(),name:`${new URL(scanResult.url).hostname} scan`,harmony:'chromatic38',base:colors[0]?.hex||base,colors,createdAt:Date.now()};setSaved(p=>[item,...p]);notify('Extracted colours saved')}}><Check size={15}/> Save extracted colours</button></section>}
        {scanResult&&<Guard fallback={<p className="error-message">The checks could not be loaded. Reload to try again.</p>}><Suspense fallback={null}><Audit key={`${scanResult.url}${scanResult.scannedAt}`} scan={scanResult} chosen={rules} palette={palette} onSave={exportFile} onCopy={async(text,what)=>{try{await navigator.clipboard.writeText(text);toast.success(`${what} copied`)}catch{notify('Clipboard unavailable')}}}/></Suspense></Guard>}</div>
        <dl className="scan-explainer"><div><dt>What gets extracted?</dt><dd>The colours of backgrounds, text, buttons, links and borders. Near-identical shades are grouped together.</dd></div><div><dt>What gets checked?</dt><dd>Text against what is really behind it, field edges, keyboard focus and how the surfaces work, in light and dark when the site has both.</dd></div><div><dt>What happens next?</dt><dd>Pick any colour it finds as your base. The harmony rules take it from there.</dd></div></dl>
      </div>
      {scanResult&&<Sampler palette={palette} placed={placed} onPlace={setPlaced} scanned={scanResult.colors} initialSource="scan"/>}
      </>}/>
      <Route path="/library" element={
      <div className="wrap panel">
        <div className="panel-heading"><div><h1>{tag('Saved palettes',1)}</h1><p>Palettes and setups are kept in this browser only. Click a name to change it. Clearing its data deletes them, so copy a link to any you want to keep.</p></div><span className="mono">{saved.length} / 60</span></div>
        {saved.length===0?<div className="empty-state"><h2>No saved palettes yet</h2><p>Save one from the generator, or scan a website and keep what you find.</p><button className="button primary" onClick={openStudio}>Build a palette</button></div>:<>{pair.length===2&&<Compare a={{name:pair[0].name,colors:pair[0].colors.map(c=>c.hex)}} b={{name:pair[1].name,colors:pair[1].colors.map(c=>c.hex)}} onOpen={colors=>{loadRecipe(recipeFor(colors));setCarried([]);openStudio()}} onClose={()=>setCompared([])}/>}{pair.length===1&&<p className="compare-hint" role="status">Choose a second palette to compare with {pair[0].name}.</p>}<div className="library-grid"><AnimatePresence initial={false} mode="popLayout">{saved.map(item=><motion.article layout="position" transition={spring} exit={{opacity:0,scale:.96,transition:{duration:.16}}} className="card library-card" key={item.id}><div className="library-swatches">{item.colors.map((c,i)=><motion.button key={i} layoutId={`saved-${item.id}-${i}`} transition={spring} style={{backgroundColor:c.hex,borderRadius:0,outlineColor:inkOn(c.hex)}} aria-label={`Copy ${c.role} ${c.hex}`} data-tip={`${c.role} ${c.hex}`} onClick={()=>copy(c.hex)}/>)}</div><div className="library-meta"><Dna colors={item.colors.map(c=>c.hex)} size={44}/><div><h3><input className="library-name" aria-label={`Name of ${item.name}`} maxLength={60} value={item.name} onChange={e=>{const name=e.target.value;setSaved(p=>p.map(x=>x.id===item.id?{...x,name}:x))}} onBlur={()=>{if(!item.name.trim())setSaved(p=>p.map(x=>x.id===item.id?{...x,name:describePalette(item.colors.map(c=>c.hex)).name}:x))}}/></h3><span className="mono">{isScan(item)?'From a website':HARMONIES.find(h=>h.id===item.harmony)?.name} · {new Date(item.createdAt).toLocaleDateString()}{item.tools&&' · full setup'}</span></div><button className="icon-button" aria-label={`Delete ${item.name}`} data-tip="Delete this palette" onClick={()=>setSaved(p=>p.filter(x=>x.id!==item.id))}><Trash2 size={15}/></button></div><button className="underline-link strong" onClick={()=>{const colors=item.colors.map(c=>c.hex);loadRecipe(recipeFor(colors,isScan(item)?undefined:item.harmony));setCarried(item.colors.map((_,i)=>`saved-${item.id}-${i}`));openStudio()}}>Open in generator</button>{typeof item.tools==='string'&&<button className="underline-link strong" data-tip="Bring back the palette with its fonts, shadows, pattern and shape" onClick={()=>{loadRecipe(recipeFor(item.colors.map(c=>c.hex),item.harmony));navigate(`/tools?tools=${encodeURIComponent(item.tools!)}`)}}>Open in Tools</button>}<button className="underline-link compare-pick" aria-pressed={compared.includes(item.id)} onClick={()=>setCompared(c=>c.includes(item.id)?c.filter(id=>id!==item.id):[...c.slice(-1),item.id])}>{compared.includes(item.id)?'Chosen':'Compare'}</button></motion.article>)}</AnimatePresence></div></>}
      </div>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>{location.pathname!=='/'&&<PaintLayer key={location.pathname}/>}</main>
    <footer className="footer"><div className="wrap">
      <div className="footer-main"><p className="footer-name">Chromatic 38</p><ul>{PAGES.map(p=><li key={p.path}><Link className="underline-link" to={p.path}>{p.label}</Link></li>)}</ul></div>
      <div className="footer-end mono"><span>Made for the love of colour.</span><div><button onClick={toggleLook}>{graffiti?'Clean look':'Graffiti'}</button><button onClick={toggleTheme}>{theme==='dark'?'Light':'Dark'}</button><button onClick={()=>window.scrollTo({top:0})}><ArrowUp size={12}/> Top</button></div></div>
    </div></footer>
    <Spray palette={palette} held={held} onHold={setHeld} hidden={overHero} tool={tool}/>
    <Tips/>
    <Toaster offset={held===null?undefined:{bottom:96}} mobileOffset={held===null?undefined:{bottom:184}} theme={theme as 'light'|'dark'} position="bottom-center" toastOptions={{style:{fontFamily:'var(--body)',background:'var(--surface)',color:'var(--fg)',borderColor:'var(--line-strong)'}}}/>
  </MotionConfig></Graffiti.Provider>
}

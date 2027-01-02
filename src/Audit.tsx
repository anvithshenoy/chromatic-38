import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CircleCheck, CircleMinus, CircleX, Columns2, Copy, Download, Info, TriangleAlert } from 'lucide-react';
import { Chevron, Collapsible, EASE, Fold, Select, Tabs } from './Controls';
import { brandOf, exempt, gridFit, gridOf, nearestSteps, onGrid, exportSuggestion, isLarge, needFor, RULES, runAudit, shownRatio, STANDARD, suggestLight, TOKENS, type Finding, type Grid, type Layout, type Result, type Scan, type Severity, type SuggestionFormat, type TextPair, type Suggestion, type Theme, type Token } from './audit';
import { contrastRatio, inkOn, type Swatch } from './colorEngine';
import { fixesFor } from './fix';
import FixPreview from './FixPreview';
import { reportFile, reportName, themeName, type ReportFormat } from './report';

const SEVERITY:Record<Severity,{icon:typeof Info;label:string}>={error:{icon:CircleX,label:'Problem'},warning:{icon:TriangleAlert,label:'Check'},info:{icon:Info,label:'Note'}};
const MODES={light:'Light',dark:'Dark',mixed:'Mixed',unknown:'Unclear'} as const,KINDS:Record<TextPair['kind'],string>={text:'Text',heading:'Headings',link:'Links',action:'Buttons',placeholder:'Placeholders',logo:'Logo',disabled:'Disabled'};
const FORMATS:readonly {value:SuggestionFormat;label:string;file:string;type:string}[]=[{value:'css',label:'CSS variables',file:'light-theme.css',type:'text/css'},{value:'json',label:'JSON tokens',file:'light-theme.json',type:'application/json'},{value:'tailwind',label:'Tailwind v4',file:'light-theme-tailwind.css',type:'text/css'}];
const groups=[...new Set(RULES.map(r=>r.category))];

const SETS=[['standard','Standard','The checks most sites need.',STANDARD],['measured','Measured only','Only limits set by WCAG. No opinions about the design.',RULES.filter(r=>r.kind==='objective').map(r=>r.id)],['all','Everything','Every check, including the stricter AAA level.',RULES.map(r=>r.id)]] as const;
const same=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(id=>b.includes(id));

/** What one check, or a group of them, found over every scanned theme, in a few words. */
function Outcome({ids,runs}:{ids:readonly string[];runs:readonly Result[][]}){
  const own=runs.flatMap(run=>run.filter(r=>ids.includes(r.rule.id))),found=own.flatMap(r=>r.findings),worst=(['error','warning','info'] as const).find(s=>found.some(f=>f.severity===s));
  const [Icon,text]=worst?[SEVERITY[worst].icon,`${found.length} found`] as const:own.some(r=>r.status==='passed')?[CircleCheck,'Passed'] as const:own.some(r=>r.status==='nothing')?[CircleMinus,'Nothing to check'] as const:[null,''] as const;
  return Icon&&<span className="rule-outcome"><Icon size={14} aria-hidden="true"/>{text}</span>;
}

/** A native checkbox with its mark drawn on top: a tick, or a dash when only part of a group is on. */
function Tick({on,some=false,...rest}:{on:boolean;some?:boolean}&Pick<React.ComponentProps<'input'>,'onChange'|'aria-label'|'aria-describedby'>){
  const still=useReducedMotion(),draw={duration:still?0:.18,ease:EASE};
  return <span className="tick"><input type="checkbox" checked={on} ref={el=>{if(el)el.indeterminate=some}} {...rest}/>
    <svg viewBox="0 0 16 16" aria-hidden="true"><AnimatePresence initial={false}>{(on||some)&&<motion.path key={on?'tick':'dash'} d={on?'M3.5 8.4 6.7 11.5 12.5 4.9':'M4 8H12'} initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} exit={{opacity:0}} transition={draw}/>}</AnimatePresence></svg></span>;
}

/** One group of checks: a switch for all of them, and the checks themselves underneath. */
function RuleGroup({name,chosen,turn,runs,first}:{name:string;chosen:readonly string[];turn:(ids:readonly string[],on:boolean)=>void;runs:readonly Result[][];first:boolean}){
  const id=useId(),[open,setOpen]=useState(first),rules=RULES.filter(r=>r.category===name),ids=rules.map(r=>r.id),on=ids.filter(i=>chosen.includes(i)).length;
  return <li className="rule-group"><div className="rule-row">
      <label className="rule-hit"><Tick on={on===ids.length} some={on>0&&on<ids.length} aria-label={`All ${name.toLowerCase()} checks`} onChange={()=>turn(ids,on<ids.length)}/></label>
      <button type="button" className="rule-open" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}><strong>{name}</strong><span className="mono">{on} of {ids.length}</span><Outcome ids={ids} runs={runs}/><Chevron open={open}/></button></div>
    <Fold open={open} id={id}><div className="rule-list" role="group" aria-label={`${name} checks`}>{rules.map(r=><label key={r.id}><Tick on={chosen.includes(r.id)} aria-describedby={`rule-${r.id}`} onChange={()=>turn([r.id],!chosen.includes(r.id))}/>
      <span><span className="rule-name"><strong>{r.title}</strong><Outcome ids={[r.id]} runs={runs}/></span><span id={`rule-${r.id}`}>{r.about} <small>{r.kind==='objective'?'Measured':'Opinion'}</small></span></span></label>)}</div></Fold></li>;
}

/** Which checks to run. They run here on what was measured, so a change shows at once. */
export function RulePicker({chosen,onChange,scan}:{chosen:readonly string[];onChange:(ids:string[])=>void;scan?:Scan|null}){
  const id=useId(),[open,setOpen]=useState(false),themes=scan?.themes,runs=useMemo(()=>themes?.map(t=>runAudit(t,themes,chosen))??[],[themes,chosen]),set=SETS.find(([,,,ids])=>same(ids,chosen));
  const turn=(ids:readonly string[],on:boolean)=>onChange(RULES.filter(r=>ids.includes(r.id)?on:chosen.includes(r.id)).map(r=>r.id));
  return <div className="rules"><button type="button" className="rules-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}><strong>Checks to run</strong><span className="mono">{set?`${set[1]}, `:''}{chosen.length} of {RULES.length}</span><Chevron open={open} size={18}/></button>
    <Fold open={open} id={id}><div className="rules-head"><Tabs id="rules-mark" label="Sets of checks" options={SETS.map(([key,name,about])=>[key,name,about] as const)} value={set?.[0]??'own' as string} onChange={key=>onChange([...SETS.find(s=>s[0]===key)![3]])}/>
      <button type="button" className="underline-link" disabled={!chosen.length} onClick={()=>onChange([])}>Clear all</button>
      <p role="status">{chosen.length?set?.[2]??'Your own choice. It is remembered in this browser.':'Nothing is chosen, so a scan lists colours and contrast but reports no findings.'}</p></div>
    <ul className="rule-groups">{groups.map((g,i)=><RuleGroup key={g} name={g} chosen={chosen} turn={turn} runs={runs} first={!i}/>)}</ul></Fold>
  </div>;
}

const Dot=({hex}:{hex:string})=><i className="dot" style={{background:hex}}/>;

function Findings({results,theme,name,url,palette,onCopy}:{url:string;palette:readonly Swatch[];results:readonly Result[];theme:Theme;name:string;onCopy:(text:string,what:string)=>void}){
  const [severity,setSeverity]=useState<Severity|'all'>('all'),[category,setCategory]=useState('all');
  const all=results.flatMap(r=>r.findings),order={error:0,warning:1,info:2},list=all.filter(f=>(severity==='all'||f.severity===severity)&&(category==='all'||f.category===category)).sort((a,b)=>order[a.severity]-order[b.severity]);
  const fixes=useMemo(()=>fixesFor(theme,results.flatMap(r=>r.findings),name),[theme,results,name]),[trying,setTrying]=useState(''),tryId=useId();
  const named=(status:Result['status'])=>results.filter(r=>r.status===status).map(r=>r.rule.title).join(', ');
  const row=(f:Finding)=>{const {icon:Icon,label}=SEVERITY[f.severity],fix=fixes.by.get(f.id);return <li key={f.id}><Collapsible label={<><span className="level"><Icon size={16} aria-hidden="true"/>{label}</span>{f.pair&&<span className="aa" aria-hidden="true" style={{color:f.pair.text,background:f.pair.background}}>Aa</span>}{!f.pair&&f.colours&&<span className="dots" aria-hidden="true">{f.colours.slice(0,4).map((c,i)=><Dot key={i} hex={c}/>)}</span>}<span className="finding-title">{f.title}</span>{f.ratio!==undefined&&<span className="mono">{shownRatio(f.ratio)}:1, needs {f.need}</span>}</>}>
    <div className="finding-body"><p>{f.about}</p><p><strong>What to do:</strong> {f.advice}</p>{fix?.css&&<div className="css-fix"><pre tabIndex={0} aria-label={`CSS that fixes: ${f.title}`}>{fix.css}</pre><button className="button" onClick={()=>onCopy(fix.css,'Fix')}><Copy size={15}/> Copy this fix</button></div>}{!!fix?.left.length&&<p>Change by hand: <span className="mono">{fix.left.join(', ')}</span>. A rule for {fix.left.length===1?'it':'them'} could also recolour something that is fine now.</p>}{f.at&&<p className="mono">{f.at}{(f.count??1)>1&&`, ${f.count} places`}</p>}<p className="mono">{f.category} · {f.kind==='objective'?'Measured against WCAG 2.2':'Opinion, not a WCAG failure'} · {Math.round(f.confidence*100)}% sure · {f.automatic?'A colour change fixes it':'Needs a design decision'}</p></div></Collapsible></li>};
  return <section aria-label="Findings"><div className="audit-head"><div><h3>Findings</h3>{fixes.css&&<p>Ready-made CSS covers {fixes.steps.length} {fixes.steps.length===1?'place':'places'}. Open a finding to see its part. See before and after tries them on a copy of the site, where you can change each colour and copy the result.</p>}</div><div className="audit-filters"><Select label="Show" value={severity} options={[{value:'all',label:'Everything'},...(['error','warning','info'] as const).map(s=>({value:s,label:`${SEVERITY[s].label} (${all.filter(f=>f.severity===s).length})`}))]} onChange={setSeverity}/><Select label="Category" value={category} options={[{value:'all',label:'All'},...groups.map(g=>({value:g,label:g}))]} onChange={setCategory}/>{fixes.css&&<button className="button" data-tip="Open the site with these fixes laid over it" aria-expanded={trying===fixes.css} aria-controls={tryId} onClick={()=>setTrying(trying===fixes.css?'':fixes.css)}><Columns2 size={15}/> See before and after</button>}{fixes.css&&<button className="button primary" onClick={()=>onCopy(fixes.css,'All fixes')}><Copy size={15}/> Copy all fixes</button>}</div></div>
    <Fold open={!!fixes.css&&trying===fixes.css} id={tryId}><FixPreview url={url} theme={theme} name={name} steps={fixes.steps} palette={palette} onCopy={onCopy} onClose={()=>setTrying('')}/></Fold>
    {list.length?<ul className="findings">{list.map(row)}</ul>:<p className="audit-empty">{all.length?'Nothing matches these filters.':results.some(r=>r.status==='passed')?'The checks that ran found nothing wrong.':'No check has run. Choose some under “Checks to run”.'}</p>}
    <dl className="rule-status">{([['passed','Passed'],['nothing','Nothing to check'],['skipped','Not run']] as const).map(([status,label])=>named(status)&&<div key={status}><dt>{status==='passed'?<CircleCheck size={15} aria-hidden="true"/>:<CircleMinus size={15} aria-hidden="true"/>}{label}</dt><dd>{named(status)}</dd></div>)}</dl>
  </section>;
}

type Verdict='fails'|'check'|'passes'|'exempt';
const VERDICTS:Record<Verdict,{label:string;icon:typeof Info}>={fails:{label:'Fails',icon:CircleX},check:{label:'Check',icon:TriangleAlert},passes:{label:'Passes',icon:CircleCheck},exempt:{label:'Exempt',icon:CircleMinus}};
function Pairs({theme}:{theme:Theme}){
  const [show,setShow]=useState<'all'|'fails'|'passes'>('all'),[kind,setKind]=useState<TextPair['kind']|'all'>('all'),[more,setMore]=useState(false);
  const rows=useMemo(()=>theme.texts.map(t=>{const ratio=contrastRatio(t.text,t.background),need=needFor(t),verdict:Verdict=exempt(t)?'exempt':ratio>=need?'passes':t.doubt?'check':'fails';return {t,ratio,need,verdict}}).sort((a,b)=>a.ratio/a.need-b.ratio/b.need),[theme]);
  const list=rows.filter(r=>(kind==='all'||r.t.kind===kind)&&(show==='all'||(show==='passes'?r.verdict==='passes':r.verdict==='fails'||r.verdict==='check'))),kinds=[...new Set(theme.texts.map(t=>t.kind))];
  return <section aria-label="Contrast"><div className="audit-head"><h3>Text and what is behind it</h3><div className="audit-filters"><Tabs id="pair-mark" label="Show pairs" options={[['all','All'],['fails','Failing'],['passes','Passing']]} value={show} onChange={setShow}/><Select label="Kind" value={kind} options={[{value:'all',label:'All'},...kinds.map(k=>({value:k,label:KINDS[k]}))]} onChange={setKind}/></div></div>
    {list.length?<ul className="pair-rows">{list.slice(0,more?undefined:12).map(({t,ratio,need,verdict},i)=>{const {icon:Icon,label}=VERDICTS[verdict];return <li key={i}><span className="pair-sample" style={{color:t.text,background:t.background,fontWeight:t.weight}}>{t.sample}</span><span className="mono">{t.text} on {t.background}<br/>{t.at}</span><span className="mono">{KINDS[t.kind]}, {Math.round(t.size*10)/10}px{isLarge(t.size,t.weight)&&' (large)'}<br/>{t.count} {t.count===1?'place':'places'}</span><span className="level"><Icon size={16} aria-hidden="true"/>{label}<b>{shownRatio(ratio)}</b><small>{verdict==='exempt'?'no minimum':`needs ${need}`}</small></span></li>})}</ul>:<p className="audit-empty">No text pairs match.</p>}
    {list.length>12&&<button className="button" aria-expanded={more} onClick={()=>setMore(!more)}>{more?'Show fewer':`Show all ${list.length}`}</button>}
    {theme.missed.count>0&&<p className="audit-note">{theme.missed.count} {theme.missed.count===1?'piece':'pieces'} of text could not be measured, because a picture, video or gradient fill leaves no single colour to compare. Check {theme.missed.count===1?'it':'them'} by eye: <span className="mono">{theme.missed.at.join(', ')}</span></p>}
  </section>;
}

const Inventory=({theme}:{theme:Theme})=><section aria-label="Colour inventory"><div className="audit-head"><h3>Where each colour is used</h3></div>
  <ul className="pair-rows inventory">{theme.colors.map(c=><li key={c.hex}><span className="pair-sample mono" style={{color:inkOn(c.hex),background:c.hex}}>{c.hex}</span><span>{c.role}<br/><span className="mono">{c.confidence?`${Math.round(c.confidence*100)}% sure`:'Role not clear'}</span></span><span className="mono">Found {c.count} {c.count===1?'time':'times'}<br/>{(c.share??0)>=.005?`About ${Math.round(c.share!*100)}% of the page`:'Small areas only'}</span><span className="mono">{c.at?.join(', ')}</span></li>)}</ul>
  {theme.tokens.length>0&&<Collapsible className="audit-more" label={`${theme.tokens.length} colour variables in the site's CSS`}><ul className="token-list">{theme.tokens.map(t=><li key={t.name}><Dot hex={t.hex}/><span className="mono">{t.name}</span><span className="mono">{t.value}</span></li>)}</ul></Collapsible>}
</section>;

const GRIDS=[['8','8 point','Every spacing is a multiple of 8px.'],['4','4 point','The half step of the 8 point grid, for small parts.']] as const;
function Spacing({layout}:{layout:Layout}){
  const [grid,setGrid]=useState<Grid>(()=>gridOf(layout.spaces)),[more,setMore]=useState(false),fit=Math.round(gridFit(layout.spaces,grid)*100);
  const rows=useMemo(()=>{const by=new Map<number,{value:number;count:number;kinds:Set<string>;at:string}>();for(const s of layout.spaces){const row=by.get(s.value);if(row){row.count+=s.count;row.kinds.add(s.kind)}else by.set(s.value,{value:s.value,count:s.count,kinds:new Set([s.kind]),at:s.at})}return [...by.values()].sort((a,b)=>b.count-a.count)},[layout]);
  const list=rows.slice(0,more?undefined:10).sort((a,b)=>a.value-b.value);
  return <section aria-label="Spacing"><div className="audit-head"><div><h3>Spacing and the grid</h3><p role="status"><strong>{fit}%</strong> of the padding, margins and gaps sit on a {grid} point grid. This is a matter of design, not a WCAG limit.</p></div><Tabs id="grid-mark" label="Grid" options={GRIDS} value={String(grid) as '4'|'8'} onChange={v=>setGrid(Number(v) as Grid)}/></div>
    <ul className="pair-rows spacing" style={{'--grid':`${grid}px`} as React.CSSProperties}>{list.map(r=>{const on=onGrid(r.value,grid);return <li key={r.value}><span className="space-bar" aria-hidden="true"><i data-off={!on||undefined} style={{width:`${r.value}px`}}/></span><strong>{r.value}px</strong><span className="mono">{[...r.kinds].join(', ')}, used {r.count} {r.count===1?'time':'times'}<br/>{r.at}</span><span className="level">{on?<CircleCheck size={16} aria-hidden="true"/>:<CircleMinus size={16} aria-hidden="true"/>}{on?'On the grid':'Off'}{!on&&<small>nearest {nearestSteps(r.value,grid)}</small>}</span></li>})}</ul>
    {rows.length>10&&<button className="button" aria-expanded={more} onClick={()=>setMore(!more)}>{more?'Show fewer':`Show all ${rows.length}`}</button>}
    <p className="audit-note">To see the page itself under the grid, open the Live preview tab and press Grid.</p>
  </section>;
}

const LABELS:Record<Token,string>={canvas:'Page',surface:'Cards','surface-subtle':'Grouped areas','surface-raised':'Menus and dialogs','surface-sunken':'Fields and code',border:'Hairlines','border-strong':'Field edges',text:'Main text','text-secondary':'Secondary text','text-tertiary':'Quiet text',accent:'Main action','on-accent':'Text on the action','accent-text':'Links',focus:'Focus ring',success:'Success',warning:'Warning',error:'Error',info:'Information'};
const REPORTS:readonly {value:ReportFormat;label:string;about:string}[]=[{value:'pdf',label:'PDF',about:'To read, print or send. Your print window opens: choose “Save as PDF” there.'},{value:'md',label:'Markdown',about:'A checklist for a developer or a coding agent, with selectors and exact colours.'},{value:'json',label:'JSON',about:'Every measurement as data, for scripts and agents.'},{value:'html',label:'Web page',about:'The PDF\'s contents as one file that opens in any browser.'}];
function Report({scan,chosen,suggestion,onSave,onCopy}:{scan:Scan;chosen:readonly string[];suggestion:Suggestion;onSave:(name:string,content:string,type:string)=>void;onCopy:(text:string,what:string)=>void}){
  const [format,setFormat]=useState<ReportFormat>('pdf'),frame=useRef<HTMLIFrameElement|null>(null),name=reportName(scan);
  useEffect(()=>()=>frame.current?.remove(),[]);
  const print=()=>{
    frame.current?.remove();
    const page=frame.current=document.createElement('iframe');page.className='print-frame';page.title='Report to print';page.setAttribute('aria-hidden','true');page.tabIndex=-1;
    page.setAttribute('sandbox','allow-same-origin allow-modals'); // no scripts: its words come from a stranger's website
    page.onload=()=>{const title=document.title;document.title=name;page.contentWindow!.focus();page.contentWindow!.print();document.title=title}; // the title becomes the file name
    page.srcdoc=reportFile('html',scan,chosen,suggestion);document.body.append(page);
  };
  const download=()=>{if(format==='pdf')print();else onSave(`${name}.${format}`,reportFile(format,scan,chosen,suggestion),{md:'text/markdown',json:'application/json',html:'text/html'}[format])};
  return <section aria-label="Report"><div className="audit-head"><div><h3>Take the report with you</h3><p>{REPORTS.find(r=>r.value===format)!.about} It covers {scan.themes!.length>1?'both themes':'the theme that was scanned'}, with the checks you chose.</p></div>
    <div className="export"><Select label="Format" value={format} options={REPORTS} onChange={setFormat}/>{format!=='pdf'&&format!=='html'&&<button className="button" onClick={()=>onCopy(reportFile(format,scan,chosen,suggestion),'Report')}><Copy size={15}/> Copy</button>}<button className="button primary" onClick={download}><Download size={15}/> {format==='pdf'?'Save as PDF':'Download'}</button></div></div></section>;
}

type Picked=Partial<Record<Token,string>>;
function Suggested({scan,made,setPicked,onSave,onCopy}:{made:Suggestion;setPicked:React.Dispatch<React.SetStateAction<Picked>>;scan:{themes:readonly Theme[]};onSave:(name:string,content:string,type:string)=>void;onCopy:(text:string,what:string)=>void}){
  const [format,setFormat]=useState<SuggestionFormat>('css');
  const failing=made.checks.filter(c=>!c.passes),file=FORMATS.find(f=>f.value===format)!,vars=Object.fromEntries(TOKENS.map(t=>[`--k-${t}`,made.tokens[t]])) as React.CSSProperties;
  return <section aria-label="Suggested light theme"><div className="audit-head"><div><h3>A light theme to try</h3><p>A proposal built from this site's colours{brandOf(scan.themes[0])?', keeping its main one':''}. It is not a copy of the original design.</p></div></div>
    <div className="suggest">
      <ul className="token-list">{TOKENS.map(t=><li key={t}><Dot hex={made.tokens[t]}/><div><strong>{LABELS[t]}</strong> <span className="mono">--{t} {made.tokens[t]}</span>{made.notes[t]&&<p>{made.notes[t]}</p>}{made.options[t]&&<div className="chips" role="group" aria-label={`Choices for ${LABELS[t].toLowerCase()}`}>{made.options[t]!.map(hex=><button key={hex} type="button" className="chip" style={{background:hex}} aria-pressed={made.tokens[t]===hex} aria-label={`Use ${hex}`} data-tip={hex} onClick={()=>setPicked(p=>{const next={...p,[t]:hex};if(t==='accent')delete next['accent-text'];return next})}/>)}</div>}</div></li>)}</ul>
      <div className="suggest-side">
        <div className="light-kit" style={vars} role="img" aria-label="Sample interface in the suggested colours: navigation, heading, card, buttons, field, statuses and a dialog">
          <div className="lk-nav"><b>Studio</b><span>Work</span><span>About</span><u>Contact</u></div>
          <p className="lk-title">Colour that holds up</p><p>Body text on the page, with a <u>link</u> in it.</p><p className="lk-muted">Secondary text, for dates and captions.</p>
          <div className="lk-row"><span className="lk-button">Get started</span><span className="lk-button" data-second>Learn more</span><span className="lk-button" data-focus>Focused</span></div>
          <div className="lk-card"><b>A card</b><p className="lk-muted">Grouped by tone and a hairline.</p><span className="lk-field">Your email</span><div className="lk-row">{(['success','warning','error','info'] as const).map(t=><span className="lk-badge" key={t} style={{color:`var(--k-${t})`}}>{LABELS[t]}</span>)}</div></div>
          <div className="lk-dialog"><b>Leave this page?</b><p className="lk-quiet">Changes are not saved yet.</p><div className="lk-row"><span className="lk-button">Stay</span><span className="lk-button" data-second>Leave</span></div></div>
        </div>
        <p role="status" className="audit-note">{failing.length?<><TriangleAlert size={15} aria-hidden="true"/> {failing.length} of {made.checks.length} pairings fall short: {failing.slice(0,4).map(c=>`${c.label} (${c.text} on ${c.on}) ${shownRatio(c.ratio)}:1, needs ${c.need}`).join('; ')}.</>:<><CircleCheck size={15} aria-hidden="true"/> All {made.checks.length} pairings reach the contrast they need.</>}</p>
        <div className="export"><Select label="Export as" value={format} options={FORMATS} onChange={setFormat}/><button className="button" onClick={()=>onCopy(exportSuggestion(format,made),file.label)}><Copy size={15}/> Copy</button><button className="button" onClick={()=>onSave(file.file,exportSuggestion(format,made),file.type)}><Download size={15}/> Download</button></div>
      </div>
    </div>
  </section>;
}

/** What a scan says about how the site's colours work. */
export default function Audit({scan,chosen,palette,onSave,onCopy}:{palette:readonly Swatch[];scan:Scan;chosen:readonly string[];onSave:(name:string,content:string,type:string)=>void;onCopy:(text:string,what:string)=>void}){
  const themes=useMemo(()=>scan.themes??[],[scan]),[index,setIndex]=useState(0),theme=themes[Math.min(index,themes.length-1)];
  const results=useMemo(()=>theme?runAudit(theme,themes,chosen):[],[theme,themes,chosen]),light=useMemo(()=>({themes}),[themes]),[picked,setPicked]=useState<Picked>({}),made=useMemo(()=>themes.length?suggestLight(light,picked):null,[light,themes,picked]);
  if(!theme||!made)return <p className="audit-note">{scan.note?'The contrast checks need a live scan. Sample data has colours only.':'This scan has colours only, without contrast checks. The scan service may need updating.'}</p>;
  const count=(s:Severity)=>results.flatMap(r=>r.findings).filter(f=>f.severity===s).length;
  return <section className="card audit" aria-label="Colour audit">
    <div className="audit-head"><div><h2>How the colours work</h2><p>This checks colour, contrast and spacing only. A clean result does not mean the site meets WCAG.</p></div>{themes.length>1&&<Tabs id="theme-mark" label="Theme" options={themes.map((t,i)=>[String(i),`${themeName(t,themes)} theme`,t.how] as const)} value={String(index)} onChange={v=>setIndex(Number(v))}/>}</div>
    <dl className="audit-facts">{([['Theme',MODES[theme.mode]],['Colours',theme.colors.length],['Elements read',theme.elements.toLocaleString()],['Problems',count('error')],['To check',count('warning')],['Notes',count('info')]] as const).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <Collapsible className="audit-more" label="How this was worked out"><ul><li>{theme.how}, in a window of {theme.viewport.width} × {theme.viewport.height}.</li>{scan.scannedAt&&<li>Scanned {new Date(scan.scannedAt).toLocaleString()}{scan.ms?`, in ${(scan.ms/1000).toFixed(1)} seconds`:''}.</li>}{theme.evidence.map(e=><li key={e}>{e}.</li>)}<li>Hover, pressed and selected states were not tried.</li></ul></Collapsible>
    {[...(scan.notes??[]),...theme.notes].map(n=><p className="audit-note" key={n}>{n}</p>)}
    <Report scan={scan} chosen={chosen} suggestion={made} onSave={onSave} onCopy={onCopy}/>
    <Findings key={`f${index}`} palette={palette} results={results} url={scan.url} theme={theme} name={themes.length>1?themeName(theme,themes):''} onCopy={onCopy}/>
    <Pairs key={`p${index}`} theme={theme}/>
    <Inventory theme={theme}/>
    {!!theme.layout?.spaces.length&&<Spacing layout={theme.layout}/>}
    <Suggested scan={light} made={made} setPicked={setPicked} onSave={onSave} onCopy={onCopy}/>
  </section>;
}

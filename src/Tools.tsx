import { useReducedMotion } from 'motion/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check, Code, Copy, Download, Link as LinkIcon, Moon, Play, RotateCcw, Shuffle, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Collapsible, Select, Tabs } from './Controls';
import { Tag } from './Spray';
import { Help } from './Tip';
import { KEY, decodeTools, DEFAULTS, demoCss, encodeTools, HOVERS, inkAt, LIMITS, MOTIONS, partColours, PARTS, patternColours, PATTERNS, PRESETS, readTools, SCALES, SHADOWS, SHAPES, shapeSvg, sizeAt, spaceSteps, SPEED, textSteps, THICK, toolCss, toolTailwind, type Mode, type Piece, type Tools as Settings } from './css';
import { fontOf, FONTS, fontStack, PAIRS, pairNote, webFonts } from './pairs';
import { buildIn, facesOf } from './fontFiles';
import { brandSheet } from './sheet';
import { starterPage } from './starter';
import { contrastRatio, describePalette, type Swatch } from './colorEngine';

const MODES=[['light','Light','See everything on a light page.'],['dark','Dark','See everything on a dark page. The copied CSS always has both.']] as const;
const JUMPS=[['shadow','Shadows'],['fonts','Fonts'],['type','Text'],['parts','Components'],['pattern','Patterns'],['shape','Shapes'],['motion','Motion'],['page','Take away']] as const;
const SCREENS=[['phone','Phone','Sizes on a screen 360 pixels wide.'],['desktop','Desktop','Sizes on a screen 1240 pixels wide or more.']] as const;
const FORMATS=[{value:'css',label:'Plain CSS'},{value:'tailwind',label:'Tailwind 4'}] as const;
const KINDS=[['starter','Starter page','A small finished web page. Replace the words and it is ready.'],['sheet','Brand sheet','Colours, fonts and the rest on a page or two, to print or send to someone.']] as const;
const DARK=[{value:'device',label:"The visitor's device"},{value:'attribute',label:'A switch on your site'}] as const;

function Slide({label,about,value,range,step=1,unit='',disabled,onChange}:{label:string;about:string;value:number;range:readonly [number,number];step?:number;unit?:string;disabled?:boolean;onChange:(v:number)=>void}){
  const id=useId();
  return <div className="slide"><div className="slide-head"><label htmlFor={id}>{label}</label><Help about={label}>{about}</Help><span className="mono">{value}{unit}</span></div><input id={id} type="range" min={range[0]} max={range[1]} step={step} value={value} aria-valuetext={`${value}${unit}`} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></div>;
}
/** Goes to a section, and marks the one being read. */
function Jump(){
  const bar=useRef<HTMLElement>(null),[here,setHere]=useState('');
  useEffect(()=>{
    const sections=[...document.querySelectorAll('.tool')];
    // Runs when a section crosses a line near the top of the window. The last one above the line is being read.
    const seen=new IntersectionObserver(()=>setHere(sections.filter(s=>s.getBoundingClientRect().top<innerHeight*.31).pop()?.getAttribute('aria-labelledby')??''),{rootMargin:'-30% 0px -69% 0px'});
    sections.forEach(s=>seen.observe(s));
    if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView(); // the page loads after the router has looked for it
    return()=>seen.disconnect();
  },[]);
  useEffect(()=>{const a=bar.current!.querySelector<HTMLElement>('[aria-current]');if(a)bar.current!.scrollTo({left:a.offsetLeft-(bar.current!.clientWidth-a.offsetWidth)/2})},[here]);
  return <nav className="segmented tool-jump" aria-label="Tools on this page" ref={bar}>{JUMPS.map(([id,name])=><a key={id} href={`#tool-${id}`} aria-current={here===`tool-${id}`?'location':undefined}>{name}</a>)}</nav>;
}
const About=({options,value}:{options:readonly (readonly [string,string,string])[];value:string})=><p className="mode-note" aria-live="polite">{options.find(([id])=>id===value)![2]}</p>;
const Inks=({palette,value,onChange}:{palette:Swatch[];value:number;onChange:(i:number)=>void})=><div className="inks" role="group" aria-label="Colour"><span className="field-label">Colour</span>{palette.map((s,i)=><button type="button" key={i} className="chip" style={{background:s.hex}} aria-pressed={i===value%palette.length} aria-label={`${s.role} ${s.hex}`} data-tip={`${s.role} ${s.hex}`} onClick={()=>onChange(i)}/>)}</div>;

/** Shadows, sizes, components, patterns and shapes in the palette's colours, as CSS to take away. */
export default function Tools({palette,link,onSave,onKeep}:{palette:Swatch[];link:string;onKeep:(tools:string)=>void;onSave:(name:string,content:string,type:string)=>void}){
  const [mine]=useState<Settings>(()=>{try{return readTools(localStorage.getItem(KEY))}catch{return DEFAULTS}}),[sent]=useState(()=>decodeTools(location.search)),[tools,setTools]=useState(sent??mine),{shadow,type,parts,pattern,shape,fonts,motion}=tools,[format,setFormat]=useState<typeof FORMATS[number]['value']>('css'),[kind,setKind]=useState<typeof KINDS[number][0]>('starter'),[run,setRun]=useState(0),still=useReducedMotion();
  const cssOf=(piece:Piece)=>format==='css'?toolCss(piece,tools,palette):toolTailwind(piece,tools,palette);
  const [mode,setMode]=useState<Mode>(()=>document.documentElement.dataset.theme==='dark'?'dark':'light'),[screen,setScreen]=useState<'phone'|'desktop'>('desktop');
  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(tools))}catch{/* storage blocked: lasts for this visit */}},[tools]);
  useEffect(()=>{
    if(!sent)return;
    history.replaceState(history.state,'',location.pathname+location.hash); // or a reload would bring the link's settings back over your changes
    if(encodeTools(sent)!==encodeTools(mine))toast('These settings replaced the ones you had',{id:'sent',duration:10000,action:{label:'Use mine',onClick:()=>setTools(mine)}});
  },[sent,mine]);
  const address=`${location.origin}/tools?${link}&tools=${encodeTools(tools)}`,mood=describePalette(palette.map(s=>s.hex)),page=(faces:string,show?:Mode)=>kind==='starter'?starterPage(tools,palette,{name:mood.name,link:address,faces,show}):brandSheet(tools,palette,{name:mood.name,mood:`${mood.word}. ${mood.about}`,link:address,faces,mode});
  const [faces,setFaces]=useState('');
  useEffect(()=>{let gone=false;buildIn(webFonts(fonts)).then(css=>{if(!gone)setFaces(css)},()=>{/* the preview falls back to the device font */});return()=>{gone=true}},[fonts]);
  const save=async()=>{
    try{onSave(`chromatic-38-${kind==='starter'?'starter':'brand-sheet'}.html`,page(await buildIn(webFonts(fonts))),'text/html');toast.success(kind==='starter'?'Starter page downloaded':'Brand sheet downloaded',{description:kind==='starter'?'Open it in a browser to see it, or in a text editor to change it.':'Open it in a browser, then press Print or save as PDF.'})}
    catch{toast.error('The fonts did not load, so nothing was downloaded.',{description:'Check your connection and try again.'})}
  };
  // Ten pairs need all the fonts, about 450 KB, so they wait until you are close to seeing them.
  const list=useRef<HTMLDivElement>(null),[near,setNear]=useState(false);
  useEffect(()=>{const seen=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setNear(true);seen.disconnect()}},{rootMargin:'200px'});seen.observe(list.current!);return()=>seen.disconnect()},[]);
  const pairs=useMemo(()=>[...PAIRS].sort((a,b)=>Number(b.suits.includes(mood.word))-Number(a.suits.includes(mood.word))),[mood.word]),note=pairNote(fonts);
  // The preview waits for a pause, since each change loads the page again.
  const next=page(faces,mode),[preview,setPreview]=useState(next);
  useEffect(()=>{const timer=setTimeout(()=>setPreview(next),300);return()=>clearTimeout(timer)},[next]);
  const share=async()=>{try{await navigator.clipboard.writeText(address);toast.success('Link copied',{description:'It opens this palette with these settings.'})}catch{toast('Clipboard unavailable')}};
  const set=<K extends Exclude<keyof Settings,'dark'>>(key:K,to:Partial<Settings[K]>)=>setTools(t=>({...t,[key]:{...t[key],...to}}));
  const copy=async(piece:Piece,name:string)=>{try{await navigator.clipboard.writeText(cssOf(piece));toast.success(`${name} copied`,{description:format==='css'?'Paste it into your stylesheet.':'Paste it into your main CSS file. It already imports Tailwind.'})}catch{toast('Clipboard unavailable')}};
  const take=(piece:Piece,name:string)=><div className="tool-take"><button className="button" onClick={()=>copy(piece,name)}><Copy size={15}/> Copy this CSS</button><Collapsible label="Show the CSS"><pre tabIndex={0} aria-label={`${name} CSS`}>{cssOf(piece)}</pre></Collapsible></div>;
  const copySvg=async()=>{try{await navigator.clipboard.writeText(shapeSvg(shape,inkAt(palette,shape.colour)));toast.success('SVG copied',{description:'Paste it into Figma, or save it as an .svg file.'})}catch{toast('Clipboard unavailable')}};
  const stage=useRef<HTMLDivElement>(null),turns=shadow.style!=='glow';
  const aim=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(!turns)return;
    if(e.type==='pointerdown')e.currentTarget.setPointerCapture(e.pointerId);else if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=stage.current!.getBoundingClientRect();set('shadow',{angle:Math.round(Math.atan2(e.clientX-r.left-r.width/2,-(e.clientY-r.top-r.height/2))*180/Math.PI)});
  };
  const width=screen==='phone'?360:1240,texts=textSteps(type),spaces=spaceSteps(type),c=partColours(palette,mode);
  const [ink,ground]={solid:[c['on-primary'],c.primary],raised:[c['on-primary'],c.primary],soft:[c['on-soft'],c.soft],outline:[c.link,c.surface]}[parts.style],ratio=contrastRatio(ink,ground),stands=parts.style==='outline'?contrastRatio(c.link,c.surface):contrastRatio(ground,c.surface);
  const marks=patternColours(pattern,palette,mode),words=Math.min(contrastRatio(c.text,marks.pattern),contrastRatio(c.text,marks['pattern-ink'])),shows=contrastRatio(marks.pattern,marks['pattern-ink']),slants=pattern.style==='stripes'||pattern.style==='grid',wavy=shape.style!=='blob';
  return <div className="wrap panel tools"><style>{facesOf(near?FONTS:webFonts(fonts))}</style><style>{demoCss(tools,palette,mode,'.tool-demo')}</style>
    <div className="panel-heading"><div><h1><Tag colour={palette[0].hex} index={0}>Build with it</Tag></h1><p>Shadows, fonts, text sizes, components, patterns, shapes and motion in the colours of {describePalette(palette.map(s=>s.hex)).name}. Take the CSS with you. <Link to="/#studio">Change the palette</Link></p></div></div>
    <div className="tool-bar">
      <Tabs id="mode-mark" label="Preview on" options={MODES} value={mode} onChange={setMode} icon={id=>id==='light'?<Sun size={15}/>:<Moon size={15}/>}/>
      <div className="lab-end"><Select label="Copy as" value={format} options={FORMATS} onChange={setFormat} help={format==='css'?'Works on any website.':'For sites built with Tailwind version 4. You get classes such as bg-primary and p-gap-4.'}/><Select label="Dark colours follow" value={tools.dark} options={DARK} onChange={dark=>setTools(t=>({...t,dark}))} help={tools.dark==='device'?'Visitors get dark colours when their phone or computer is set to dark.':'Dark colours show when your page has data-theme="dark" on its html element.'}/>
        <button className="button" data-tip="Start this page over. You can undo it." onClick={()=>{const before=tools;setTools(DEFAULTS);toast('Settings reset',{action:{label:'Undo',onClick:()=>setTools(before)}})}}><RotateCcw size={15}/> Reset</button>
        <button className="button" data-tip="Keep the palette and everything on this page in your library" onClick={()=>onKeep(encodeTools(tools))}><Check size={15}/> Save setup</button>
        <button className="button" data-tip="Copy a link that opens this palette with these settings" onClick={share}><LinkIcon size={15}/> Copy link</button>
        <button className="button primary" data-tip="Everything on this page in one stylesheet" onClick={()=>copy('all','All the CSS')}><Copy size={15}/> Copy all CSS</button></div></div>
    <Jump/>

    <section className="tool" aria-labelledby="tool-shadow"><div className="tool-side"><h2 id="tool-shadow"><Tag colour={palette[1%palette.length].hex} index={1%palette.length}>Shadows</Tag></h2><p>Plain grey shadows look dirty on coloured pages, so these carry a little of your base colour.</p>
      <Tabs id="shadow-mark" label="Shadow style" options={SHADOWS} value={shadow.style} onChange={style=>set('shadow',{style})}/><About options={SHADOWS} value={shadow.style}/>
      <Slide label="Height" about="How far the box floats above the page. Go high and the shadow gets long and soft." value={shadow.depth} range={LIMITS.depth} unit="px" onChange={depth=>set('shadow',{depth})}/>
      <Slide label="Strength" about="How dark the shadow is. Most sites overdo this; try 50% first." value={shadow.strength} range={LIMITS.strength} unit="%" onChange={strength=>set('shadow',{strength})}/>
      <Slide label="Light from" about={turns?'Where the light is. 0° is straight above. Keep the same angle across your site or it looks odd.':'A glow spreads evenly, so it has no direction.'} value={shadow.angle} range={LIMITS.angle} unit="°" disabled={!turns} onChange={angle=>set('shadow',{angle})}/></div>
      <div className="tool-main"><div className="tool-demo shadow-stage" ref={stage} data-turns={turns||undefined} onPointerDown={aim} onPointerMove={aim}>
        {turns&&<i className="sun" aria-hidden="true" style={{left:`${50+Math.sin(shadow.angle*Math.PI/180)*45}%`,top:`${50-Math.cos(shadow.angle*Math.PI/180)*41}%`}}/>}
        {[['sm','Small','Buttons'],['md','Medium','Cards'],['lg','Large','Menus and dialogs']].map(([id,name,use])=><div key={id} style={{boxShadow:`var(--shadow-${id})`}}><strong>{name}</strong><span>{use}</span></div>)}</div>
        {turns&&<p className="tool-hint">Drag across the picture to move the light.{mode==='dark'&&shadow.style!=='crisp'&&' Dark pages hide most shadows, so try Glow or add a border there.'}</p>}{take('shadow','Shadows')}</div></section>

    <section className="tool" aria-labelledby="tool-fonts"><div className="tool-side"><h2 id="tool-fonts"><Tag colour={palette[7%palette.length].hex} index={7%palette.length}>Fonts</Tag></h2><p>One font to get attention, one to read. Your palette feels {mood.word.toLowerCase()}, so the pairs that suit it come first.</p>
      <Select label="Headings" value={fonts.heading} options={FONTS.map(f=>({value:f.id,label:f.name}))} onChange={heading=>set('fonts',{heading})} help="Used for titles only, so it can have some personality."/>
      <Select label="Text" value={fonts.body} options={FONTS.filter(f=>f.reads).map(f=>({value:f.id,label:f.name}))} onChange={body=>set('fonts',{body})} help="Only fonts that stay easy to read in long paragraphs are listed here."/>
      <p className="tool-hint" role="status"><b>{note.good?'Works well.':'Too alike.'}</b> {note.text}</p></div>
      <div className="tool-main"><div className="tool-demo font-stage"><h3>Paint the town on Sunday</h3><p>Bring old clothes and one colour you love. We have the wall, the ladders and far too much tea. Doors open at 10:30 and it is free for under 16s.</p><span className="ui-button">Save my place</span></div>
        <div className="pairs" ref={list} role="group" aria-label="Font pairs">{pairs.map(p=><button type="button" key={p.name} aria-pressed={p.heading===fonts.heading&&p.body===fonts.body} onClick={()=>set('fonts',{heading:p.heading,body:p.body})}>
          <span className="pair-name">{p.name}{p.suits.includes(mood.word)&&<em>Suits {mood.name}</em>}</span><strong style={{fontFamily:fontStack(p.heading),fontWeight:fontOf(p.heading).weight}}>Colour first</strong><span style={{fontFamily:fontStack(p.body)}}>{p.about}</span></button>)}</div>
        {webFonts(fonts).length>0&&<p className="tool-hint">{webFonts(fonts).map(f=>f.name).join(' and ')} {webFonts(fonts).length>1?'are':'is'} free to use anywhere. This CSS loads {webFonts(fonts).length>1?'them':'it'} from Google Fonts; the starter page below has {webFonts(fonts).length>1?'them':'it'} built in.</p>}{take('fonts','Fonts')}</div></section>

    <section className="tool" aria-labelledby="tool-type"><div className="tool-side"><h2 id="tool-type"><Tag colour={palette[2%palette.length].hex} index={2%palette.length}>Text and spacing</Tag></h2><p>Everything here comes from one scale and grows with the screen, so phones don't need their own rules.</p>
      <Tabs id="type-scale-mark" label="Scale" options={SCALES} value={type.style} onChange={style=>set('type',{style,...PRESETS[style]})}/><About options={SCALES} value={type.style}/>
      <Slide label="Body text" about="The size of ordinary paragraphs on a phone. Under 16 pixels, long reads get tiring." value={type.size} range={LIMITS.size} unit="px" onChange={size=>set('type',{size})}/>
      <Slide label="Size jump" about="How much bigger each heading is than the last. Phones get a smaller jump, or long words would run off the side." value={type.ratio} range={LIMITS.ratio} step={.01} unit="×" onChange={ratio=>set('type',{ratio})}/>
      <Slide label="Breathing room" about="Loosens or tightens every gap at once." value={type.room} range={LIMITS.room} step={.05} unit="×" onChange={room=>set('type',{room})}/></div>
      <div className="tool-main"><Tabs id="screen-mark" label="Screen size" options={SCREENS} value={screen} onChange={setScreen}/>
        <div className="tool-demo type-stage" tabIndex={0} role="group" aria-label="Text size samples">{[...texts].reverse().map(s=><div key={s.name}><span className="mono">{s.name}<br/>{Math.round(sizeAt(s,width))}px</span><p style={{fontSize:sizeAt(s,width),lineHeight:s.leading,...(s.name==='base'||s.name==='sm'?{}:{fontFamily:'var(--font-heading)',fontWeight:'var(--weight-heading)'})}}>{s.name==='base'||s.name==='sm'?'Colour carries mood before a word is read.':'Colour first'}</p></div>)}</div>
        <div className="space-stage" role="img" aria-label={`Gaps: ${spaces.map(s=>`${Math.round(sizeAt(s,width))} pixels`).join(', ')}`}>{spaces.map(s=><div key={s.name}><i style={{width:sizeAt(s,width),height:sizeAt(s,width)}}/><span className="mono">{s.name}<br/>{Math.round(sizeAt(s,width))}px</span></div>)}</div>{take('type','Text and spacing')}</div></section>

    <section className="tool" aria-labelledby="tool-parts"><div className="tool-side"><h2 id="tool-parts"><Tag colour={palette[3%palette.length].hex} index={3%palette.length}>Components</Tag></h2><p>Buttons, a text field and a card that share one style. Whatever base you choose, the text stays readable.</p>
      <Tabs id="parts-mark" label="Component style" options={PARTS} value={parts.style} onChange={style=>set('parts',{style})}/><About options={PARTS} value={parts.style}/>
      <Slide label="Corners" about="0 is square. Cards come out a bit rounder than buttons, because matching corners look wrong at different sizes." value={parts.corner} range={LIMITS.corner} unit="px" onChange={corner=>set('parts',{corner})}/>
      <Slide label="Border" about="Set it to 0 for no lines. Text fields keep one pixel anyway, or nobody would find them." value={parts.line} range={LIMITS.line} unit="px" onChange={line=>set('parts',{line})}/>
      <Slide label="Focus ring" about="Shows people using a keyboard where they are. You can make it thinner, but not remove it." value={parts.ring} range={LIMITS.ring} unit="px" onChange={ring=>set('parts',{ring})}/>
      <Select label="When pointed at" value={parts.hover} options={HOVERS.map(([value,label])=>({value,label}))} onChange={hover=>set('parts',{hover})} help={HOVERS.find(([id])=>id===parts.hover)![2]}/></div>
      <div className="tool-main"><div className="tool-demo parts-stage">
        <form className="ui-card" onSubmit={e=>e.preventDefault()}><h3>Join the studio</h3><p>One short letter about colour every month.</p><label>Email<input className="ui-input" type="email" placeholder="you@example.com" autoComplete="off"/></label><button className="ui-button" type="button">Sign me up</button></form>
        <dl>{[['Normal',''],['Pointed at','hover'],['Keyboard focus','focus-visible'],['Switched off','off']].map(([name,state])=><div key={name}><dt>{name}</dt><dd><button className="ui-button" type="button" tabIndex={-1} data-state={state||undefined} disabled={state==='off'}>Button</button></dd></div>)}</dl></div>
        <p className="tool-hint" role="status"><b>{ratio.toFixed(1)}:1</b> button text contrast. {ratio>=7?'Easy to read, even with low vision.':'Passes the 4.5:1 needed for small text.'}{stands<3&&` The button ${parts.style==='soft'?'tint':'colour'} is close to the card behind it, so rely on its text, or add a border or a shadow.`}</p>{take('parts','Components')}</div></section>

    <section className="tool" aria-labelledby="tool-pattern"><div className="tool-side"><h2 id="tool-pattern"><Tag colour={palette[4%palette.length].hex} index={4%palette.length}>Patterns</Tag></h2><p>Backgrounds drawn by the browser. There is no image to download, and they stay sharp on every screen.</p>
      <Tabs id="pattern-mark" label="Pattern" options={PATTERNS} value={pattern.style} onChange={style=>set('pattern',{style,thick:THICK[style]})}/><About options={PATTERNS} value={pattern.style}/>
      <Inks palette={palette} value={pattern.colour} onChange={colour=>set('pattern',{colour})}/>
      <Slide label="Strength" about="How much of the colour shows. Under 25% is usually enough behind text." value={pattern.strength} range={LIMITS.strength} unit="%" onChange={strength=>set('pattern',{strength})}/>
      <Slide label="Spacing" about="The distance from one mark to the next. Small ones read as texture, large ones as decoration." value={pattern.gap} range={LIMITS.gap} unit="px" onChange={gap=>set('pattern',{gap})}/>
      <Slide label="Thickness" about={pattern.style==='checks'?'Checks always fill half the space, so this does nothing here.':'How much of each step the mark fills. Lines never go under one pixel.'} value={pattern.thick} range={LIMITS.thick} unit="%" disabled={pattern.style==='checks'} onChange={thick=>set('pattern',{thick})}/>
      <Slide label="Turn" about={slants?'Turns the lines. 45° is the classic stripe.':'Dots and checks only line up straight, so they cannot turn.'} value={pattern.turn} range={LIMITS.turn} step={5} unit="°" disabled={!slants} onChange={turn=>set('pattern',{turn})}/></div>
      <div className="tool-main"><div className="tool-demo"><div className="ui-pattern pattern-stage"><h3>Open all summer</h3><p>Words on a pattern have to win. If you squint and lose them, turn the strength down.</p></div></div>
        <p className="tool-hint" role="status"><b>{words.toFixed(1)}:1</b> text contrast where it is weakest. {words>=4.5?'Small text is fine on top.':'Small text needs 4.5:1, so lower the strength or put the words on a plain box.'}{shows<1.08&&' This colour almost matches the page, so the pattern barely shows.'}</p>{take('pattern','Pattern')}</div></section>

    <section className="tool" aria-labelledby="tool-shape"><div className="tool-side"><h2 id="tool-shape"><Tag colour={palette[5%palette.length].hex} index={5%palette.length}>Shapes</Tag></h2><p>Blobs and waves that stretch to fit their box. Press Another one until you like it.</p>
      <Tabs id="shape-mark" label="Shape" options={SHAPES} value={shape.style} onChange={style=>set('shape',{style})}/><About options={SHAPES} value={shape.style}/>
      <Inks palette={palette} value={shape.colour} onChange={colour=>set('shape',{colour})}/>
      <Slide label="Bends" about="How many times the edge changes direction. Fewer looks calmer." value={shape.bends} range={LIMITS.bends} onChange={bends=>set('shape',{bends})}/>
      <Slide label="Swing" about={wavy?'How far the waves rise and fall.':'How far it strays from a circle.'} value={shape.swing} range={LIMITS.swing} unit="%" onChange={swing=>set('shape',{swing})}/>
      <Slide label="Height" about={wavy?'The height on a wide screen. Phones get down to half of it.':'A blob takes the size of its box, so set the width on your own page.'} value={shape.tall} range={LIMITS.tall} step={5} unit="px" disabled={!wavy} onChange={tall=>set('shape',{tall})}/></div>
      <div className="tool-main"><div className="tool-demo shape-stage" data-wavy={wavy||undefined}>{wavy&&<div><h3>Your section ends here</h3><p>The wave takes over from a straight edge.</p></div>}<div className="ui-shape"/></div>
        <p className="tool-hint">{wavy?'Put an empty element with this class last in the section, and give the next section the same colour. For a top edge, add rotate: 180deg.':'The class works on an empty element, a photo or a video.'}{contrastRatio(inkAt(palette,shape.colour),c.background)<1.15&&' This colour almost matches the page behind it, so try another.'}</p>
        <div className="button-row"><button className="button" onClick={()=>set('shape',{seed:Math.floor(Math.random()*LIMITS.seed[1])})}><Shuffle size={15}/> Another one</button><button className="button" data-tip="The shape as a picture, for Figma or an image file" onClick={copySvg}><Code size={15}/> Copy SVG</button></div>{take('shape','Shape')}</div></section>

    <section className="tool" aria-labelledby="tool-motion"><div className="tool-side"><h2 id="tool-motion"><Tag colour={palette[1%palette.length].hex} index={1%palette.length}>Motion</Tag></h2><p>How things arrive on the page. Anyone who has asked their device for less motion gets a plain fade.</p>
      <Tabs id="motion-mark" label="Movement" options={MOTIONS} value={motion.style} onChange={style=>{set('motion',{style,speed:SPEED[style]});setRun(run+1)}}/><About options={MOTIONS} value={motion.style}/>
      <Slide label="Speed" about="How long one move takes. Past half a second, people are waiting for you." value={motion.speed} range={LIMITS.speed} step={10} unit="ms" onChange={speed=>set('motion',{speed})}/>
      <Slide label="Distance" about="How far things travel as they appear. At 0 they only fade." value={motion.travel} range={LIMITS.travel} unit="px" onChange={travel=>set('motion',{travel})}/>
      <Slide label="Gap" about="The wait between one thing and the next. At 0 they all arrive together." value={motion.stagger} range={LIMITS.stagger} step={10} unit="ms" onChange={stagger=>set('motion',{stagger})}/>
      <Slide label="Bounce" about={motion.style==='bouncy'?'How far it goes past the end before coming back.':'Only the Bouncy style uses this.'} value={motion.bounce} range={LIMITS.bounce} unit="%" disabled={motion.style!=='bouncy'} onChange={bounce=>set('motion',{bounce})}/></div>
      <div className="tool-main"><div className="tool-demo motion-stage" key={run}>{['First','Second','Third'].map((name,i)=><div className="ui-card ui-enter" style={{'--order':i} as React.CSSProperties} key={name}><h3>{name}</h3><p>{['Straight away.','Just behind it.','Last one in.'][i]}</p></div>)}</div>
        <div className="button-row"><button className="button" onClick={()=>setRun(run+1)}><Play size={15}/> Play again</button></div>
        <p className="tool-hint">{still?'Your device asks for less motion, so the cards above stay still.':'Add the class ui-enter to anything. Set --order to 1, 2 or 3 in its style to make it wait its turn.'}</p>{take('motion','Motion')}</div></section>

    <section className="tool" aria-labelledby="tool-page"><div className="tool-side"><h2 id="tool-page"><Tag colour={palette[6%palette.length].hex} index={6%palette.length}>Take it away</Tag></h2><p>Everything above, put together in one file that opens in any browser.</p>
      <Tabs id="kind-mark" label="What to download" options={KINDS} value={kind} onChange={setKind}/><About options={KINDS} value={kind}/>
      <p className="tool-hint">{kind==='sheet'?'It uses the light or dark preview you picked at the top of this page.':tools.dark==='device'?"It follows the visitor's light or dark setting.":'It has its own light and dark button, and remembers the choice.'} The link to these settings is saved at the top of the file.</p>
      <div><button className="button primary" onClick={save}><Download size={15}/> Download {kind==='starter'?'the page':'the sheet'}</button></div></div>
      <div className="tool-main"><Tabs id="page-mark" label="Page width" options={SCREENS.map(([id,name])=>[id,name] as const)} value={screen} onChange={setScreen}/>
        <iframe className="page-stage" data-phone={screen==='phone'||undefined} title={kind==='starter'?'Starter page preview':'Brand sheet preview'} sandbox="" srcDoc={preview}/></div></section>
  </div>;
}

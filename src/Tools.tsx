import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Copy, Moon, RotateCcw, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Select, Tabs } from './Controls';
import { Tag } from './Spray';
import { Help } from './Tip';
import { DEFAULTS, demoCss, HOVERS, LIMITS, partColours, PARTS, PRESETS, readTools, SCALES, SHADOWS, sizeAt, spaceSteps, textSteps, toolCss, type Mode, type Piece, type Tools as Settings } from './css';
import { contrastRatio, describePalette, type Swatch } from './colorEngine';

const KEY='chromatic38-tools';
const MODES=[['light','Light','See everything on a light page.'],['dark','Dark','See everything on a dark page. The copied CSS always has both.']] as const;
const SCREENS=[['phone','Phone','Sizes on a screen 360 pixels wide.'],['desktop','Desktop','Sizes on a screen 1240 pixels wide or more.']] as const;
const DARK=[{value:'device',label:"The visitor's device"},{value:'attribute',label:'A switch on your site'}] as const;

function Slide({label,about,value,range,step=1,unit='',disabled,onChange}:{label:string;about:string;value:number;range:readonly [number,number];step?:number;unit?:string;disabled?:boolean;onChange:(v:number)=>void}){
  const id=useId();
  return <div className="slide"><div className="slide-head"><label htmlFor={id}>{label}</label><Help about={label}>{about}</Help><span className="mono">{value}{unit}</span></div><input id={id} type="range" min={range[0]} max={range[1]} step={step} value={value} aria-valuetext={`${value}${unit}`} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></div>;
}
const About=({options,value}:{options:readonly (readonly [string,string,string])[];value:string})=><p className="mode-note" aria-live="polite">{options.find(([id])=>id===value)![2]}</p>;

/** Shadows, sizes and components in the palette's colours, as CSS to take away. */
export default function Tools({palette}:{palette:Swatch[]}){
  const [tools,setTools]=useState<Settings>(()=>{try{return readTools(localStorage.getItem(KEY))}catch{return DEFAULTS}}),{shadow,type,parts}=tools;
  const [mode,setMode]=useState<Mode>(()=>document.documentElement.dataset.theme==='dark'?'dark':'light'),[screen,setScreen]=useState<'phone'|'desktop'>('desktop');
  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(tools))}catch{/* storage blocked: lasts for this visit */}},[tools]);
  const set=<K extends 'shadow'|'type'|'parts'>(key:K,to:Partial<Settings[K]>)=>setTools(t=>({...t,[key]:{...t[key],...to}}));
  const copy=async(piece:Piece,name:string)=>{try{await navigator.clipboard.writeText(toolCss(piece,tools,palette));toast.success(`${name} copied`,{description:'Paste it into your stylesheet.'})}catch{toast('Clipboard unavailable')}};
  const take=(piece:Piece,name:string)=><div className="tool-take"><button className="button" onClick={()=>copy(piece,name)}><Copy size={15}/> Copy this CSS</button><details><summary>Show the CSS</summary><pre tabIndex={0} aria-label={`${name} CSS`}>{toolCss(piece,tools,palette)}</pre></details></div>;
  const stage=useRef<HTMLDivElement>(null),turns=shadow.style!=='glow';
  const aim=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(!turns)return;
    if(e.type==='pointerdown')e.currentTarget.setPointerCapture(e.pointerId);else if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=stage.current!.getBoundingClientRect();set('shadow',{angle:Math.round(Math.atan2(e.clientX-r.left-r.width/2,-(e.clientY-r.top-r.height/2))*180/Math.PI)});
  };
  const width=screen==='phone'?360:1240,texts=textSteps(type),spaces=spaceSteps(type),c=partColours(palette,mode);
  const [ink,ground]={solid:[c['on-primary'],c.primary],raised:[c['on-primary'],c.primary],soft:[c['on-soft'],c.soft],outline:[c.link,c.surface]}[parts.style],ratio=contrastRatio(ink,ground),stands=parts.style==='outline'?contrastRatio(c.link,c.surface):contrastRatio(ground,c.surface);
  return <div className="wrap panel tools"><style>{demoCss(tools,palette,mode,'.tool-demo')}</style>
    <div className="panel-heading"><div><h1><Tag colour={palette[0].hex} index={0}>Build with it</Tag></h1><p>Shadows, text sizes and a few components in the colours of {describePalette(palette.map(s=>s.hex)).name}. Take the CSS with you. <Link to="/#studio">Change the palette</Link></p></div></div>
    <div className="tool-bar">
      <Tabs id="mode-mark" label="Preview on" options={MODES} value={mode} onChange={setMode} icon={id=>id==='light'?<Sun size={15}/>:<Moon size={15}/>}/>
      <div className="lab-end"><Select label="Dark colours follow" value={tools.dark} options={DARK} onChange={dark=>setTools(t=>({...t,dark}))} help={tools.dark==='device'?'Visitors get dark colours when their phone or computer is set to dark.':'Dark colours show when your page has data-theme="dark" on its html element.'}/>
        <button className="button" data-tip="Start this page over. You can undo it." onClick={()=>{const before=tools;setTools(DEFAULTS);toast('Settings reset',{action:{label:'Undo',onClick:()=>setTools(before)}})}}><RotateCcw size={15}/> Reset</button>
        <button className="button primary" data-tip="Colours, shadows, sizes and components in one stylesheet" onClick={()=>copy('all','All the CSS')}><Copy size={15}/> Copy all CSS</button></div></div>

    <section className="tool" aria-labelledby="tool-shadow"><div className="tool-side"><h2 id="tool-shadow"><Tag colour={palette[1%palette.length].hex} index={1%palette.length}>Shadows</Tag></h2><p>Plain grey shadows look dirty on coloured pages, so these carry a little of your base colour.</p>
      <Tabs id="shadow-mark" label="Shadow style" options={SHADOWS} value={shadow.style} onChange={style=>set('shadow',{style})}/><About options={SHADOWS} value={shadow.style}/>
      <Slide label="Height" about="How far the box floats above the page. Go high and the shadow gets long and soft." value={shadow.depth} range={LIMITS.depth} unit="px" onChange={depth=>set('shadow',{depth})}/>
      <Slide label="Strength" about="How dark the shadow is. Most sites overdo this; try 50% first." value={shadow.strength} range={LIMITS.strength} unit="%" onChange={strength=>set('shadow',{strength})}/>
      <Slide label="Light from" about={turns?'Where the light is. 0° is straight above. Keep the same angle across your site or it looks odd.':'A glow spreads evenly, so it has no direction.'} value={shadow.angle} range={LIMITS.angle} unit="°" disabled={!turns} onChange={angle=>set('shadow',{angle})}/></div>
      <div className="tool-main"><div className="tool-demo shadow-stage" ref={stage} data-turns={turns||undefined} onPointerDown={aim} onPointerMove={aim}>
        {turns&&<i className="sun" aria-hidden="true" style={{left:`${50+Math.sin(shadow.angle*Math.PI/180)*45}%`,top:`${50-Math.cos(shadow.angle*Math.PI/180)*41}%`}}/>}
        {[['sm','Small','Buttons'],['md','Medium','Cards'],['lg','Large','Menus and dialogs']].map(([id,name,use])=><div key={id} style={{boxShadow:`var(--shadow-${id})`}}><strong>{name}</strong><span>{use}</span></div>)}</div>
        {turns&&<p className="tool-hint">Drag across the picture to move the light.{mode==='dark'&&shadow.style!=='crisp'&&' Dark pages hide most shadows, so try Glow or add a border there.'}</p>}{take('shadow','Shadows')}</div></section>

    <section className="tool" aria-labelledby="tool-type"><div className="tool-side"><h2 id="tool-type"><Tag colour={palette[2%palette.length].hex} index={2%palette.length}>Text and spacing</Tag></h2><p>Everything here comes from one scale and grows with the screen, so phones don't need their own rules.</p>
      <Tabs id="type-scale-mark" label="Scale" options={SCALES} value={type.style} onChange={style=>set('type',{style,...PRESETS[style]})}/><About options={SCALES} value={type.style}/>
      <Slide label="Body text" about="The size of ordinary paragraphs on a phone. Under 16 pixels, long reads get tiring." value={type.size} range={LIMITS.size} unit="px" onChange={size=>set('type',{size})}/>
      <Slide label="Size jump" about="How much bigger each heading is than the last. Phones get a smaller jump, or long words would run off the side." value={type.ratio} range={LIMITS.ratio} step={.01} unit="×" onChange={ratio=>set('type',{ratio})}/>
      <Slide label="Breathing room" about="Loosens or tightens every gap at once." value={type.room} range={LIMITS.room} step={.05} unit="×" onChange={room=>set('type',{room})}/></div>
      <div className="tool-main"><Tabs id="screen-mark" label="Screen size" options={SCREENS} value={screen} onChange={setScreen}/>
        <div className="tool-demo type-stage" tabIndex={0} role="group" aria-label="Text size samples">{[...texts].reverse().map(s=><div key={s.name}><span className="mono">{s.name}<br/>{Math.round(sizeAt(s,width))}px</span><p style={{fontSize:sizeAt(s,width),lineHeight:s.leading}}>{s.name==='base'||s.name==='sm'?'Colour carries mood before a word is read.':'Colour first'}</p></div>)}</div>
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
  </div>;
}

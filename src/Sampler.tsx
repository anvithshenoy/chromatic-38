import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Sprayed, Tag } from './Spray';
import { contrastRatio, inkOn, paintSite, siteTokens, type Placed, type Slot, type Swatch } from './colorEngine';

const TEMPLATES={
  shop:{label:'Shop',name:'Harbour Ceramics',links:['Tableware','Glazes','Visit'],title:'Plates for slow mornings',text:'Stoneware thrown in small batches and glazed by hand.',action:'Shop the set',second:'See the glazes',cards:[['Breakfast plate','£24'],['Tall mug','£18'],['Serving bowl','£46']]},
  app:{label:'App',name:'Tidemark',links:['Today','Projects','Team'],title:'This week is on track',text:'Eleven of fourteen tasks are done and nothing is blocked.',action:'Add a task',second:'View timeline',cards:[['Tasks done','11 of 14'],['Hours logged','32'],['Next review','Friday']]},
  kit:{label:'Interface',name:'Fieldwork',links:['Overview','Members','Billing'],title:'Invite your team',text:'They get an email and can join straight away.',action:'Send invite',second:'Copy link',cards:[['Seats used','7 of 10'],['Plan','Studio'],['Renews','4 March']]},
  journal:{label:'Journal',name:'Northlight',links:['Essays','Places','Archive'],title:'Why harbours paint their doors',text:'Bright paint once told sailors which house was home.',action:'Read the essay',second:'Save for later',cards:[['The last lamp keeper','6 min'],['A map of salt','9 min'],['Rooms facing north','4 min']]},
} as const;
const SLOTS:readonly (readonly [Slot,string])[]=[['background','Background'],['text','Text'],['primary','Button'],['accent','Accent']];
type Template=keyof typeof TEMPLATES;
type Source='palette'|'scan';
const spring={type:'spring',duration:.7,bounce:.12} as const;

/** One sample site whose blocks rearrange between templates and take their colours from a palette. */
export default function Sampler({palette,placed:kept,onPlace,scanned,initialSource='palette'}:{palette:Swatch[];placed:Placed;onPlace:(placed:Placed)=>void;scanned?:Swatch[];initialSource?:Source}){
  const [template,setTemplate]=useState<Template>('shop');
  const [source,setSource]=useState<Source>(initialSource);
  const colours=source==='scan'&&scanned?scanned:palette;
  // Painting your palette is kept in the link; painting a scan lasts as long as the scan does.
  const [onScan,setOnScan]=useState<Placed>({}),scanning=source==='scan'&&!!scanned,placed=scanning?onScan:kept,setPlaced=(next:Placed)=>scanning?setOnScan(next):onPlace(next);
  const [aim,setAim]=useState<Slot|null>(null),[over,setOver]=useState<Slot|null>(null),[burst,setBurst]=useState(0);
  const still=useReducedMotion(),dragged=useRef(false);
  const isPlaced=(slot:Slot)=>placed[slot]!==undefined&&!!colours[placed[slot]];
  const theme=paintSite(colours,placed),tokens=siteTokens(theme),site=TEMPLATES[template],done=SLOTS.filter(([slot])=>isPlaced(slot)).length;
  // Where a tapped can goes: the slot that was chosen, or the first empty one.
  const next=aim??SLOTS.find(([slot])=>!isPlaced(slot))?.[0]??null;
  const place=(slot:Slot,i:number)=>{setPlaced({...placed,[slot]:i});setAim(null)};
  const tapCan=(i:number)=>{if(dragged.current)return;if(next)place(next,i);else toast('Every part is painted. Tap one to clear it, or drag a can onto it.')};
  const tapSlot=(slot:Slot)=>{if(isPlaced(slot)){const next={...placed};delete next[slot];setPlaced(next)}setAim(slot)};
  const slotAt=(e:MouseEvent|TouchEvent|PointerEvent)=>{
    if(!('clientX' in e))return null;
    for(const el of document.elementsFromPoint(e.clientX,e.clientY)){const hit=el.closest<HTMLElement>('[data-slot]');if(hit)return hit.dataset.slot as Slot}
    return null;
  };
  const changeSource=(s:Source)=>{setSource(s);setAim(null)};
  const buttonInk=inkOn(theme.primary);
  const checks=[['Text on background',contrastRatio(theme.text,theme.background)],['Button label',contrastRatio(buttonInk,theme.primary)],['Button on background',contrastRatio(theme.primary,theme.background),3]] as const;
  const readable=checks.every(([,ratio,need=4.5])=>ratio>=need);
  const copyTheme=async()=>{
    try{await navigator.clipboard.writeText(`:root {\n${Object.entries(tokens).map(([name,hex])=>`  --${name}: ${hex};`).join('\n')}\n}\n`)}catch{toast('Clipboard unavailable');return}
    toast.success('Site theme copied',{description:'Sixteen CSS variables, from background to error.'});if(!still)setBurst(n=>n+1);
  };
  const choice=<T extends string>(id:string,options:readonly(readonly [T,string])[],value:T,set:(v:T)=>void,label:string)=>
    <div className="segmented" role="group" aria-label={label}>{options.map(([key,text])=><button key={key} aria-pressed={value===key} onClick={()=>set(key)}>{value===key&&<motion.span className="segment-mark" layoutId={id} transition={spring}/>}<span>{text}</span></button>)}</div>;
  return <section className="sampler" id="preview"><div className="wrap">
    <div className="panel-heading"><div><h2><Tag colour={palette[1].hex} index={1}>See it on a website</Tag></h2><p>Drag a can onto any part of the site to paint it, or tap a can to fill the next part.</p></div>
      <div className="sampler-controls">{scanned&&choice<Source>('source-mark',[['scan','Scanned colours'],['palette','New palette']],source==='scan'?'scan':'palette',changeSource,'Preview colours')}{choice<Template>('template-mark',(Object.keys(TEMPLATES) as Template[]).map(k=>[k,TEMPLATES[k].label] as const),template,setTemplate,'Sample template')}</div></div>
    <div className="sampler-light" style={{'--a':theme.primary,'--b':theme.accent} as React.CSSProperties}><Sprayed frame colour={theme.accent} index={Math.max(0,colours.findIndex(c=>c.hex===theme.accent))}/>
      <motion.div className="site" data-slot="background" data-over={over??undefined} data-template={template} role="img" aria-label={`Sample ${site.label.toLowerCase()} website in the ${source==='scan'&&scanned?'scanned colours':'current palette'}`}
        style={{'--site-bg':theme.background,'--site-text':theme.text,'--site-primary':theme.primary,'--site-ink':buttonInk,'--site-accent':theme.accent,...Object.fromEntries(Object.entries(tokens).map(([k,v])=>[`--t-${k}`,v]))} as React.CSSProperties}>
        <motion.div layout transition={spring} className="site-nav"><motion.strong layout="position">{site.name}</motion.strong><span className="site-links">{site.links.map(l=><span key={l}>{l}</span>)}</span></motion.div>
        <motion.div layout="position" transition={spring} className="site-copy"><p className="site-title" data-slot="text">{site.title}</p><p data-slot="text">{site.text}</p><div className="site-actions"><span className="site-button" data-slot="primary">{site.action}</span><span className="site-second" data-slot="accent">{site.second}</span></div></motion.div>
        {template==='kit'?<motion.div className="site-kit" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.3}}>
          <div className="kit-field"><b>Email</b><span>name@studio.com</span><small>We only use it for the invite.</small></div>
          <div className="kit-row"><span className="kit-badge" data-tone="secondary">Editor</span><span className="kit-badge" data-tone="accent" data-slot="accent">New</span><span className="kit-switch"><i/></span><span>Can publish</span></div>
          {([['success','Invite sent'],['warning','Three seats left'],['error','That address is not valid']] as const).map(([tone,message])=><p className="kit-alert" key={tone} style={{'--tone':`var(--t-${tone})`} as React.CSSProperties}>{message}</p>)}
        </motion.div>:<div className="site-media">{colours.slice(0,8).map((c,i)=><motion.span key={i} layout transition={{...spring,delay:i*.025}} style={{background:c.hex,borderRadius:template==='shop'?200:template==='app'?8:2,'--i':i,'--h':`${38+(i*37+20)%60}%`} as React.CSSProperties}/>)}</div>}
        <div className="site-cards">{site.cards.map(([title,detail],i)=><motion.div key={i} layout transition={{...spring,delay:i*.03}} style={{borderRadius:10}} className="site-card"><motion.span layout="position">{title}</motion.span><motion.strong layout="position">{detail}</motion.strong></motion.div>)}</div>
      </motion.div>
      {burst>0&&<span className="burst" key={burst} aria-hidden="true">{Array.from({length:28},(_,i)=><motion.i key={i} style={{background:colours[i%colours.length].hex}} initial={{x:0,y:0,scale:.3,opacity:1}} animate={{x:Math.cos(i*2.4)*(140+i*13),y:Math.sin(i*2.4)*(90+i*7)+60,scale:.5+i%4*.35,opacity:0}} transition={{duration:1.1,ease:[.16,1,.3,1],opacity:{delay:.45,duration:.6}}}/>)}</span>}
    </div>
    <div className="builder">
      <ul className="shelf" aria-label="Spray cans">{colours.slice(0,8).map((c,i)=><li key={i}><motion.button className="shelf-can" drag dragSnapToOrigin dragMomentum={false} whileHover={{y:-4}} whileDrag={{scale:1.12,rotate:-10,zIndex:5}} onDragStart={()=>{dragged.current=true}} onDrag={e=>setOver(slotAt(e))} onDragEnd={e=>{const slot=slotAt(e);if(slot)place(slot,i);setOver(null);setTimeout(()=>{dragged.current=false})}} onClick={()=>tapCan(i)}
        aria-label={`Paint ${next?SLOTS.find(([slot])=>slot===next)![1].toLowerCase():'the site'} with ${c.role} ${c.hex}`}><i style={{backgroundColor:c.hex}}/></motion.button><span className="mono">{c.hex}</span></li>)}</ul>
      <div className="slots"><ul>{SLOTS.map(([slot,name])=><li key={slot}><button data-slot={slot} data-filled={isPlaced(slot)||undefined} data-next={next===slot||undefined} data-over={over===slot||undefined} onClick={()=>tapSlot(slot)} aria-label={isPlaced(slot)?`${name}, ${theme[slot]}. Clear it`:`${name}, chosen automatically. Paint this next`}><motion.i key={`${isPlaced(slot)}${theme[slot]}`} initial={{scale:.6}} animate={{scale:1}} transition={{type:'spring',duration:.35,bounce:.45}} style={{backgroundColor:isPlaced(slot)?theme[slot]:undefined}}/><span>{name}<small className="mono">{isPlaced(slot)?theme[slot]:'Auto'}</small></span></button></li>)}</ul>
        <div className="builder-end"><p aria-live="polite">{done} of 4 painted{done===4?readable?'. Everything is readable.':'. Something is hard to read, try another can.':''}</p>{done>0&&<button className="underline-link" onClick={()=>{setPlaced({});setAim(null)}}>Start over</button>}<button className={`button${done===4&&readable?' primary':''}`} onClick={copyTheme}>{done===4&&readable?<Check size={15}/>:<Copy size={15}/>} Copy site theme</button></div></div>
    </div>
    <ul className="checks">{checks.map(([label,ratio,need=4.5])=><li key={label}><span>{label}</span><strong>{ratio.toFixed(1)}:1</strong><span>{ratio>=need?'Passes AA':`Below ${need}:1`}</span></li>)}</ul>
  </div></section>;
}

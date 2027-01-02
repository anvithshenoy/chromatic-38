import { contrastRatio, familyOf, hexToHsl, hexToOklab, hslToHex, inkOn, mix, nameColour, oklabDistance, readable, type Scanned } from './colorEngine.ts';

/** What the scan service measured. Rules run on this in the browser, so choosing other checks needs no new scan. */
export type Mode='light'|'dark'|'mixed'|'unknown';
/** Why a measurement is less than certain: a gradient behind it, layers that overlap, or text hidden from screen readers. */
export type Doubt='gradient'|'afloat'|'decoration';
export type TextPair={text:string;background:string;size:number;weight:number;kind:'text'|'heading'|'link'|'action'|'placeholder'|'logo'|'disabled';at:string;also?:string[];sample:string;count:number;faded:boolean;doubt?:Doubt};
/** `also`: other places with the same colours, for the first 20. */
export type Edge={edges:string[];outside:string;at:string;also?:string[];count:number;doubt?:Doubt};
export type Surface={fill:string;outside:string;border?:string;shadow:boolean;kind:'raised'|'sunken'|'card'|'section'|'box';at:string;count:number};
export type Focus={at:string;changed:boolean;native:boolean;marks:[mark:string,against:string][]};
export type Tone='success'|'warning'|'error'|'info';
export type Status={tone:Tone;hex:string;cue:boolean;at:string};
/** One spacing value, and how often the page sets it. */
export type Space={value:number;kind:'padding'|'margin'|'gap';at:string;count:number};
/** `nearly`: blocks whose left edge misses a line that others share by a few pixels. */
export type Layout={spaces:Space[];nearly:{x:number;near:number;at:string;count:number}[]};
export type Found=Scanned&{confidence?:number;share?:number;at?:string[]};
/** How to get back to a theme: the device setting, or the page's own controls in this order. */
export type Reach={dark?:true;press?:string[]};
/** `strays`: text that changed with the device's dark setting although the page stayed as it was. */
export type Theme={mode:Mode;how:string;evidence:string[];canvas:string;viewport:{width:number;height:number};elements:number;colors:Found[];cover:[hex:string,share:number][];texts:TextPair[];missed:{count:number;at:string[]};fields:Edge[];surfaces:Surface[];statuses:Status[];focus:Focus[];tokens:{name:string;value:string;hex:string}[];notes:string[];strays?:TextPair[];layout?:Layout;reach?:Reach;icons?:{at:string;count:number}[]};
export type Scan={url:string;colors:Found[];note?:string;schemaVersion?:number;scannedAt?:string;ms?:number;themes?:Theme[];notes?:string[]};

export const AA=4.5,AA_LARGE=3,NON_TEXT=3;
/** WCAG's large text: 24px, or 18.66px (14pt) in bold. */
export const isLarge=(size:number,weight:number)=>size>=24||(size>=18.66&&weight>=700);
export const needFor=(t:{size:number;weight:number})=>isLarge(t.size,t.weight)?AA_LARGE:AA;
/** Cut, not rounded, so 4.496 is never shown as a failing 4.50. */
export const shownRatio=(r:number)=>(Math.floor(r*100+1e-9)/100).toFixed(2);
/** Logos and disabled controls have no contrast requirement in WCAG. */
export const exempt=(t:TextPair)=>t.kind==='logo'||t.kind==='disabled';
export const DOUBTS:Record<Doubt,string>={gradient:'A gradient is behind it, so this is its hardest point to read.',afloat:'Layers overlap here, so check it by eye.',decoration:'It is hidden from screen readers, so it may only be decoration.'};

export type Severity='error'|'warning'|'info';
export type Finding={id:string;rule:string;category:string;kind:'objective'|'heuristic';severity:Severity;title:string;about:string;at?:string;places?:string[];count?:number;pair?:{text:string;background:string};ratio?:number;need?:number;colours?:string[];advice:string;confidence:number;automatic:boolean};
type Draft=Omit<Finding,'id'|'rule'|'category'|'kind'>;
/** `check` returns null when the page has nothing for it to look at, which is not the same as passing. */
export type Rule={id:string;category:string;kind:'objective'|'heuristic';title:string;about:string;standard:boolean;check:(theme:Theme,all:readonly Theme[])=>Draft[]|null};

const chroma=(hex:string)=>{const {a,b}=hexToOklab(hex);return Math.hypot(a,b)},light=(hex:string)=>hexToOklab(hex).L;
const isLightTheme=(t:Theme)=>light(t.canvas)>=.6,percent=(n:number)=>`${Math.round(n*100)}%`;
const sure=(doubt:Doubt|undefined)=>({confidence:doubt?.5:.95});
/** Two ways out: the text colour that works here, and the background that would suit the text as it is. */
function correction(text:string,background:string,need:number,faded=false){
  const ink=readable(text,background,need),ground=readable(background,text,need);
  return `Change the text to ${ink} (${shownRatio(contrastRatio(ink,background))}:1)${ground===background?'':`, or the background to ${ground} (${shownRatio(contrastRatio(text,ground))}:1)`}.${faded?' Opacity makes this text paler, so set the colour without it.':''}`;
}
const readText=(texts:readonly TextPair[],need:(t:TextPair)=>number,draft:(t:TextPair,ratio:number,need:number)=>Partial<Draft>):Draft[]=>texts.flatMap(t=>{
  const ratio=contrastRatio(t.text,t.background),wanted=need(t);if(ratio>=wanted)return [];
  return [{severity:t.doubt?'warning':'error',title:`“${t.sample}” is hard to read`,about:`${Math.round(t.size*10)/10}px ${t.kind==='text'?'text':`${t.kind} text`} in ${t.text} on ${t.background} has ${shownRatio(ratio)}:1 and needs ${wanted}:1.${t.doubt?` ${DOUBTS[t.doubt]}`:''}`,at:t.at,places:[t.at,...(t.also??[])],count:t.count,pair:{text:t.text,background:t.background},ratio,need:wanted,advice:correction(t.text,t.background,wanted,t.faded),automatic:!t.doubt,...sure(t.doubt),...draft(t,ratio,wanted)} satisfies Draft];
}).sort((a,b)=>a.ratio!/a.need!-b.ratio!/b.need!);

export type Grid=4|8;
/** Half a pixel either way is rounding, not a choice. */
export const onGrid=(value:number,grid:Grid)=>Math.abs(value-Math.round(value/grid)*grid)<=.5;
export const toGrid=(value:number,grid:Grid)=>Math.max(grid,Math.round(value/grid)*grid);
/** The nearest step in words, or both when it is halfway: 6px could become 4 or 8. */
export const nearestSteps=(value:number,grid:Grid)=>value>grid&&value%grid===grid/2?`${value-grid/2}px or ${value+grid/2}px`:`${toGrid(value,grid)}px`;
/** How much of the page's spacing sits on a grid, from 0 to 1, counting every use. */
export function gridFit(spaces:readonly Space[],grid:Grid){const all=spaces.reduce((n,s)=>n+s.count,0);return all?spaces.reduce((n,s)=>n+(onGrid(s.value,grid)?s.count:0),0)/all:0}
/** The grid a page seems to follow. The 8 point grid allows 4 as a half step, so 4 is the fallback. */
export const gridOf=(spaces:readonly Space[]):Grid=>gridFit(spaces,8)>=.8?8:4;
/** Spacing is the same in both themes, so it is judged once. */
const layoutOnce=(theme:Theme,all:readonly Theme[])=>all[0]===theme?theme.layout:undefined;

/** Add a check by adding an entry. Nothing else has to change. */
export const RULES:readonly Rule[]=[
  {id:'text-contrast',category:'Contrast',kind:'objective',title:'Text contrast (AA)',about:'Every text colour against what is really behind it: 4.5:1, or 3:1 when large.',standard:true,
    check:({texts})=>{const list=texts.filter(t=>!exempt(t)&&t.kind!=='placeholder');return list.length?readText(list,needFor,()=>({})):null}},
  {id:'placeholder-contrast',category:'Contrast',kind:'objective',title:'Placeholder contrast',about:'Placeholder text needs 4.5:1 like any other text.',standard:true,
    check:({texts})=>{const list=texts.filter(t=>t.kind==='placeholder');return list.length?readText(list,needFor,()=>({})):null}},
  {id:'text-contrast-aaa',category:'Contrast',kind:'objective',title:'Text contrast (AAA)',about:'The stricter level: 7:1, or 4.5:1 when large. For reference; AA is the usual target.',standard:false,
    check:({texts})=>{const list=texts.filter(t=>!exempt(t));return list.length?readText(list.filter(t=>contrastRatio(t.text,t.background)>=needFor(t)),t=>needFor(t)===AA?7:4.5,t=>({severity:'info',title:`“${t.sample}” passes AA, not AAA`})):null}},
  {id:'field-edges',category:'Contrast',kind:'objective',title:'Form field edges',about:'The edge or fill of a field needs 3:1 against the page, so people can see where to type.',standard:true,
    check:({fields})=>fields.length?fields.flatMap((f):Draft[]=>{
      const best=f.edges.reduce((a,b)=>contrastRatio(b,f.outside)>contrastRatio(a,f.outside)?b:a,f.outside),ratio=contrastRatio(best,f.outside);if(ratio>=NON_TEXT)return [];
      const fix=readable(best,f.outside,NON_TEXT);
      return [{severity:f.doubt?'warning':'error',title:'A form field is hard to make out',about:f.edges.length?`Its clearest edge, ${best} on ${f.outside}, has ${shownRatio(ratio)}:1 and needs 3:1.`:`It has no edge or fill that differs from ${f.outside}.`,at:f.at,places:[f.at,...(f.also??[])],count:f.count,colours:[best,f.outside],ratio,need:NON_TEXT,advice:`Give it a border of ${fix} (${shownRatio(contrastRatio(fix,f.outside))}:1).`,automatic:!f.doubt,...sure(f.doubt)}];
    }):null},
  {id:'focus-contrast',category:'Interaction',kind:'objective',title:'Focus ring contrast',about:'The mark that shows keyboard focus needs 3:1 against what is around it.',standard:true,
    check:({focus})=>{const list=focus.filter(f=>f.marks.length&&!f.native);return list.length?list.flatMap((f):Draft[]=>{
      const [mark,against]=f.marks.reduce((a,b)=>contrastRatio(...b)>contrastRatio(...a)?b:a),ratio=contrastRatio(mark,against);if(ratio>=NON_TEXT)return [];
      const fix=readable(mark,against,NON_TEXT);
      return [{severity:'warning',title:'Keyboard focus is hard to see',about:`The clearest focus mark, ${mark} on ${against}, has ${shownRatio(ratio)}:1 and needs 3:1.`,at:f.at,colours:[mark,against],ratio,need:NON_TEXT,advice:`Use ${fix} for the ring here (${shownRatio(contrastRatio(fix,against))}:1).`,automatic:true,confidence:.8}];
    }):null}},
  {id:'focus-visible',category:'Interaction',kind:'heuristic',title:'Focus is shown at all',about:'Something should change when a link, button or field takes keyboard focus. Up to 15 kinds are tried.',standard:true,
    check:({focus})=>focus.length?focus.filter(f=>!f.changed).map(f=>({severity:'warning',title:'No change seen on focus',about:'Nothing measurable changed when this took focus. A change further away in the page would be missed.',at:f.at,advice:'Press Tab to reach it. If nothing shows, add a :focus-visible outline of 2px or more.',automatic:false,confidence:.7})):null},
  {id:'surfaces',category:'Surfaces',kind:'heuristic',title:'Surfaces can be told apart',about:'Cards and panels should differ from the page by tone, border or both.',standard:true,
    check:({surfaces})=>{const list=surfaces.filter(s=>s.kind!=='section'&&s.kind!=='sunken');return list.length?list.filter(s=>oklabDistance(s.fill,s.outside)<.02&&(!s.border||contrastRatio(s.border,s.outside)<1.15)).slice(0,8).map(s=>({severity:'info',title:s.shadow?'Only a shadow separates this from the page':'This surface blends into the page',about:`Its fill ${s.fill} is almost the same as ${s.outside} around it${s.border?`, and its border ${s.border} is as faint`:', and it has no border'}.`,at:s.at,count:s.count,colours:[s.fill,s.outside],advice:`Add a hairline border such as ${mix(s.outside,inkOn(s.outside),.16)}, or a slightly different fill.`,automatic:false,confidence:.7})):null}},
  {id:'flat',category:'Surfaces',kind:'heuristic',title:'Neutral balance',about:'Looks for a page that is flat because nearly everything shares one tone, or harsh because it is pure black on pure white.',standard:true,
    check:theme=>{
      if(!theme.cover.length)return null;const out:Draft[]=[],same=theme.cover.reduce((n,[hex,share])=>n+(oklabDistance(hex,theme.canvas)<.02?share:0),0),steps=theme.surfaces.filter(s=>oklabDistance(s.fill,s.outside)>=.02||s.border).length;
      if(same>.9&&!steps)out.push({severity:'info',title:'The page is one flat tone',about:`About ${percent(same)} of it is ${theme.canvas} or nearly so, with no bordered or tinted surfaces.`,colours:[theme.canvas],advice:`Group related content on a second tone, such as ${mix(theme.canvas,inkOn(theme.canvas),.04)}.`,automatic:false,confidence:.6});
      const harsh=theme.texts.find(t=>t.kind==='text'&&t.text==='#000000'&&t.background==='#FFFFFF');
      if(harsh)out.push({severity:'info',title:'Pure black on pure white',about:'This passes every contrast check, but some people find the glare tiring in long reading.',at:harsh.at,count:harsh.count,colours:['#000000','#FFFFFF'],advice:'A near-black such as #1A1A1A keeps over 17:1. Leave it if the starkness is intended.',automatic:false,confidence:.5});
      return out}},
  {id:'text-levels',category:'Text',kind:'heuristic',title:'Text hierarchy',about:'Main, secondary and quiet text should look different, without too many near-identical greys.',standard:true,
    check:({texts})=>{
      const neutral=texts.filter(t=>!exempt(t)&&!t.faded&&chroma(t.text)<.05);if(!neutral.length)return null;
      const shades=[...new Set(neutral.map(t=>t.text))],close=shades.flatMap((a,i)=>shades.slice(i+1).filter(b=>a!==b&&oklabDistance(a,b)<.03).map(b=>[a,b])),out:Draft[]=[];
      if(close.length>3)out.push({severity:'info',title:'Several text greys are nearly the same',about:`${close.length} pairs are too close to tell apart, such as ${close[0][0]} and ${close[0][1]}.`,colours:close[0],advice:'Settle on three: main, secondary and quiet.',automatic:false,confidence:.6});
      const headings=texts.filter(t=>t.kind==='heading'),body=texts.filter(t=>t.kind==='text').sort((a,b)=>b.count-a.count)[0],weak=body&&headings.find(h=>h.size<=body.size&&h.weight<=body.weight&&h.text!==body.text);
      if(weak)out.push({severity:'info',title:'A heading differs from body text only by colour',about:`“${weak.sample}” is ${weak.size}px at weight ${weak.weight}, no larger or bolder than body text.`,at:weak.at,colours:[weak.text,body.text],advice:'Make it larger or bolder as well.',automatic:false,confidence:.6});
      return out}},
  {id:'accents',category:'Accent',kind:'heuristic',title:'Accent discipline',about:'Counts strong hues that compete, and strong colour that covers a large part of the page.',standard:true,
    check:theme=>{
      const strong=theme.colors.filter(c=>chroma(c.hex)>=.08);if(!strong.length)return null;
      const hues:string[]=[];for(const c of strong)if(!familyOf(c.hex,hues))hues.push(c.hex);
      const out:Draft[]=[],big=theme.cover.find(([hex,share])=>chroma(hex)>=.08&&share>.3&&oklabDistance(hex,theme.canvas)>=.05);
      if(hues.length>3)out.push({severity:'info',title:`${hues.length} strong hues compete`,about:`${hues.slice(0,6).map(h=>`${nameColour(h)} ${h}`).join(', ')}.`,colours:hues.slice(0,6),advice:'Let one hue mark actions. Keep the others for status, charts or illustration.',automatic:false,confidence:.5});
      if(big)out.push({severity:'info',title:'One strong colour covers much of the page',about:`${big[0]} fills about ${percent(big[1])} of it.`,colours:[big[0]],advice:'If it competes with the content, use a pale tint for the large areas and keep the full strength for actions.',automatic:false,confidence:.5});
      return out}},
  {id:'status',category:'Status',kind:'heuristic',title:'Status colours',about:'Success, warning, error and information should each keep one hue, differ from one another, and never rely on colour alone.',standard:true,
    check:({statuses})=>{
      if(!statuses.length)return null;const out:Draft[]=[],strong=statuses.filter(s=>chroma(s.hex)>=.05);
      for(const tone of ['success','warning','error','info'] as const){const own=strong.filter(s=>s.tone===tone),other=own.find(s=>!familyOf(s.hex,[own[0].hex]));if(other)out.push({severity:'info',title:`“${tone}” has two different hues`,about:`${own[0].hex} at ${own[0].at}, and ${other.hex} here.`,at:other.at,colours:[own[0].hex,other.hex],advice:`Pick one of them for every ${tone} message.`,automatic:false,confidence:.6})}
      const clash=strong.flatMap((a,i)=>strong.slice(i+1).filter(b=>b.tone!==a.tone&&oklabDistance(a.hex,b.hex)<.06).map(b=>[a,b] as const))[0];
      if(clash)out.push({severity:'warning',title:`“${clash[0].tone}” and “${clash[1].tone}” look alike`,about:`${clash[0].hex} and ${clash[1].hex} are hard to tell apart.`,at:clash[1].at,colours:[clash[0].hex,clash[1].hex],advice:'Move one of them to another hue, and name the state in words or with an icon.',automatic:false,confidence:.6});
      for(const s of statuses.filter(s=>!s.cue).slice(0,4))out.push({severity:'warning',title:`“${s.tone}” is shown by colour alone`,about:'It has no text, icon or label.',at:s.at,colours:[s.hex],advice:'Add a word or an icon, so it does not depend on seeing the colour.',automatic:false,confidence:.6});
      return out}},
  {id:'theme-mix',category:'Themes',kind:'objective',title:'Follows the page, not the device',about:'On a device set to dark, a page that stays light must not switch single colours to their dark version.',standard:true,
    check:({strays})=>strays?readText(strays.filter(t=>!exempt(t)),needFor,t=>({title:`“${t.sample}” follows the device, not the page`,about:`With the device set to dark the page keeps its theme, but this text becomes ${t.text} on ${t.background}: ${shownRatio(contrastRatio(t.text,t.background))}:1, and it needs ${needFor(t)}:1.`,advice:`Tie this colour to the site's own theme setting instead of prefers-color-scheme. ${correction(t.text,t.background,needFor(t),t.faded)}`,automatic:false})):null},
  {id:'theme-fixed',category:'Themes',kind:'heuristic',title:'Colours that ignore the theme',about:'Needs both themes. Finds text that keeps its colour in both and fails in one of them.',standard:true,
    check:(theme,all)=>{
      const other=all.find(t=>t!==theme);if(!other)return null;
      const there=new Map(other.texts.map(t=>[`${t.at}|${t.sample}`,t]));
      return theme.texts.flatMap((t):Draft[]=>{const o=there.get(`${t.at}|${t.sample}`);if(!o||exempt(t)||o.text!==t.text||o.background===t.background)return [];
        const ratio=contrastRatio(t.text,t.background),need=needFor(t);if(ratio>=need||contrastRatio(o.text,o.background)<need)return [];
        return [{severity:'warning',title:`“${t.sample}” keeps its colour in both themes`,about:`${t.text} works on ${o.background} in the other theme, but has ${shownRatio(ratio)}:1 on ${t.background} here.`,at:t.at,count:t.count,pair:{text:t.text,background:t.background},ratio,need,advice:`Give this theme its own value. ${correction(t.text,t.background,need,t.faded)}`,automatic:false,confidence:.8}]})}},
  {id:'theme-brand',category:'Themes',kind:'heuristic',title:'One brand in both themes',about:'Needs both themes. The main strong colour should keep its hue from one to the other.',standard:true,
    check:(theme,all)=>{
      const other=all.find(t=>t!==theme),here=brandOf(theme),there=other&&brandOf(other);if(!here||!there)return null;
      return familyOf(here,[there])||familyOf(there,other.colors.filter(c=>chroma(c.hex)>=.06).map(c=>c.hex))&&other.colors.some(c=>familyOf(c.hex,[here]))?[]:[{severity:'info',title:'The main colour changes hue between themes',about:`It is ${nameColour(here)} ${here} here and ${nameColour(there)} ${there} in the other theme.`,colours:[here,there],advice:'Keep the hue and change only its lightness, unless the difference is meant.',automatic:false,confidence:.5}]}},
  {id:'spacing-grid',category:'Layout',kind:'heuristic',title:'Spacing on the 8 point grid',about:'Padding, margins and gaps should step by 8px, or by 4px for small parts. Judged once, on the first theme.',standard:true,
    check:(theme,all)=>{
      const spaces=layoutOnce(theme,all)?.spaces;if(!spaces?.length)return null;
      const grid=gridOf(spaces),fit=gridFit(spaces,grid),off=spaces.filter(s=>!onGrid(s.value,grid)).sort((a,b)=>b.count-a.count);
      if(fit<.5)return [{severity:'info',title:'Spacing does not follow a 4 or 8 point grid',about:`Only ${percent(fit)} of it does. The most common values off the grid are ${off.slice(0,5).map(s=>`${s.value}px`).join(', ')}.`,at:off[0].at,advice:'Choose a short scale, such as 4, 8, 16, 24, 32, 48 and 64px, and move values to the nearest step. Spacing that scales with the window or the text size will not fit, and that can be fine.',automatic:false,confidence:.6}];
      return off.filter(s=>s.count>1).slice(0,6).map(s=>({severity:'info',title:`${s.value}px ${s.kind} is off the ${grid} point grid`,about:`${percent(fit)} of the page's spacing is on a ${grid}px step, but this is not.`,at:s.at,count:s.count,advice:`Use ${nearestSteps(s.value,grid)}. Leave it if it scales with the window or the text size on purpose.`,automatic:false,confidence:.6}))}},
  {id:'spacing-scale',category:'Layout',kind:'heuristic',title:'A short spacing scale',about:'A page reads as orderly when it repeats a few spacings. More than 14 different ones is a lot.',standard:true,
    check:(theme,all)=>{
      const spaces=layoutOnce(theme,all)?.spaces;if(!spaces?.length)return null;
      const values=[...new Set(spaces.map(s=>s.value))].sort((a,b)=>a-b),once=values.filter(v=>spaces.reduce((n,s)=>n+(s.value===v?s.count:0),0)===1);
      return values.length>14?[{severity:'info',title:`${values.length} different spacings`,about:`They run from ${values[0]}px to ${values[values.length-1]}px${once.length?`, and ${once.length} of them ${once.length===1?'is':'are'} used only once`:''}.`,advice:'Keep the ones used most and fold the rest into their nearest neighbour.',automatic:false,confidence:.5}]:[]}},
  {id:'edges-align',category:'Layout',kind:'heuristic',title:'Left edges line up',about:'Finds blocks that miss a line shared by at least five others by 2 or 3px, which looks like a slip.',standard:true,
    check:(theme,all)=>{
      const layout=layoutOnce(theme,all);if(!layout?.spaces.length)return null;
      return layout.nearly.slice(0,6).map(n=>({severity:'info',title:`An edge is ${Math.round(Math.abs(n.x-n.near)*10)/10}px out of line`,about:`It starts at ${n.x}px, while others start at ${n.near}px.`,at:n.at,count:n.count,advice:`Move it to ${n.near}px, or far enough away to look deliberate.`,automatic:false,confidence:.5}))}},
  {id:'icons-drawn',category:'Motion',kind:'heuristic',title:'Icons are drawn',about:'Finds icons that take up room but show nothing, as when a drawing effect never runs. Scans have reduced motion switched on, as some visitors do. Judged once, on the first theme.',standard:true,
    check:({icons})=>icons?icons.map(i=>({severity:'info',title:'An icon is there but not drawn',about:'It takes up room, but none of its shapes showed after scrolling to it and waiting, with reduced motion on.',at:i.at,count:i.count,advice:'If it draws itself in, show it finished when prefers-reduced-motion is set to reduce. Leave it if it is meant to be empty until something happens.',automatic:false,confidence:.7})):null},
];
export const STANDARD:readonly string[]=RULES.filter(r=>r.standard).map(r=>r.id);

export type Result={rule:Rule;status:'passed'|'found'|'nothing'|'skipped';findings:Finding[]};
/** Runs the chosen rules on one theme. Rules that were not chosen, or had nothing to look at, say so instead of passing. */
export function runAudit(theme:Theme,all:readonly Theme[],chosen:readonly string[]):Result[] {
  return RULES.map(rule=>{
    if(!chosen.includes(rule.id))return {rule,status:'skipped',findings:[]};
    const drafts=rule.check(theme,all);if(!drafts)return {rule,status:'nothing',findings:[]};
    // The same pair in the same kind of place is one problem, however many elements have it.
    const seen=new Map<string,Finding>();
    for(const d of drafts){
      const key=[d.pair?`${d.pair.text}|${d.pair.background}|${d.need}`:`${d.title}|${d.at}|${d.colours}`].join(),same=seen.get(key);
      if(same){same.count=(same.count??1)+(d.count??1);if(same.places)same.places=[...new Set([...same.places,...(d.places??[])])]}else seen.set(key,{...d,id:`${rule.id}-${seen.size+1}`,rule:rule.id,category:rule.category,kind:rule.kind});
    }
    return {rule,status:seen.size?'found':'passed',findings:[...seen.values()]};
  });
}
/** Reads a saved choice. Anything unknown is dropped; nothing valid means the standard set. */
export function readRules(saved:string|null):string[] {
  try{const list:unknown=JSON.parse(saved??'');return Array.isArray(list)?RULES.filter(r=>list.includes(r.id)).map(r=>r.id):[...STANDARD]}catch{return [...STANDARD]}
}

/** The site's main strong colour: what its logo, buttons and links use, before anything else. */
export function brandOf(theme:Pick<Theme,'colors'>):string|undefined {
  const strong=theme.colors.filter(c=>chroma(c.hex)>=.06);
  return (strong.find(c=>/logo|button|link/i.test(c.role))??strong[0])?.hex;
}

export const TOKENS=['canvas','surface','surface-subtle','surface-raised','surface-sunken','border','border-strong','text','text-secondary','text-tertiary','accent','on-accent','accent-text','focus','success','warning','error','info'] as const;
export type Token=typeof TOKENS[number];
export type Check={label:string;text:Token;on:Token;need:number;ratio:number;passes:boolean};
export type Suggestion={tokens:Record<Token,string>;notes:Partial<Record<Token,string>>;options:Partial<Record<Token,string[]>>;checks:Check[]};
const USES:readonly (readonly [Token,readonly Token[],number,string])[]=(()=>{
  const all=['canvas','surface','surface-subtle','surface-raised','surface-sunken'] as const;
  return [['text',all,7,'Main text'],['text-secondary',all,AA,'Secondary text'],['text-tertiary',all,AA,'Quiet text and placeholders'],['accent-text',all,AA,'Links'],['on-accent',['accent'],AA,'Button label'],['accent',['canvas','surface'],NON_TEXT,'Button edge'],['border-strong',all,NON_TEXT,'Field edge'],['focus',all,NON_TEXT,'Focus ring'],
    ...(['success','warning','error','info'] as const).map(t=>[t,all,AA,`${t[0].toUpperCase()}${t.slice(1)} text`] as const)];
})();
const HUES:Record<Tone,number>={success:145,warning:35,error:4,info:212};
/** A light theme proposed from the scanned colours. It is a proposal, not a reconstruction. `picked` replaces tokens by hand; every pair is checked again. */
export function suggestLight(scan:{themes:readonly Theme[]},picked:Partial<Record<Token,string>>={}):Suggestion {
  const source=scan.themes.find(isLightTheme)??scan.themes[0],own=isLightTheme(source),brand=brandOf(source)??'',lead=brand||source.texts[0]?.text||'#333333',{h,s}=hexToHsl(lead),notes:Suggestion['notes']={},options:Suggestion['options']={};
  // White leaves no room for a lighter surface, so a white page moves down a step and its cards stay white.
  const canvas=own&&light(source.canvas)>=.92&&light(source.canvas)<.99?source.canvas:hslToHex(h,brand?Math.min(s,.35):0,.965);
  if(canvas!==source.canvas)notes.canvas=own?'A step below white, so that white cards stand out.':'The scan found no light theme, so this is a pale tint of the main colour.';
  const body=source.texts.filter(t=>t.kind==='text'&&own).sort((a,b)=>b.count-a.count),darkest=body.map(t=>t.text).sort((a,b)=>light(a)-light(b))[0],ink=darkest&&light(darkest)<.4?darkest:hslToHex(h,Math.min(s,.25),.1);
  const surface=mix(canvas,'#FFFFFF',.7),sunken=mix(canvas,ink,.05),on=(hex:string,need:number)=>readable(hex,sunken,need+.05);
  const text=on(ink,7),quiet=body.map(t=>t.text).filter(t=>chroma(t)<.05&&contrastRatio(t,sunken)>=AA&&oklabDistance(t,text)>.1).sort((a,b)=>light(a)-light(b));
  const accent=picked.accent??lead,tone=(t:Tone)=>{const found=source.statuses.find(x=>x.tone===t&&chroma(x.hex)>=.08)?.hex;return on(found??hslToHex(HUES[t],.7,.38),AA)};
  const link=on(accent,AA),secondary=quiet[0]??on(mix(text,canvas,.25),AA);
  const tokens:Record<Token,string>={canvas,surface,'surface-subtle':mix(canvas,ink,.025),'surface-raised':'#FFFFFF','surface-sunken':sunken,border:mix(canvas,ink,.14),'border-strong':on(mix(canvas,ink,.45),NON_TEXT),
    text,'text-secondary':secondary,'text-tertiary':on(mix(text,canvas,.42),AA),accent,'on-accent':inkOn(accent),'accent-text':link,focus:on(accent,NON_TEXT),success:tone('success'),warning:tone('warning'),error:tone('error'),info:tone('info'),...picked};
  if(!brand)notes.accent='No strong colour was found on the page, so this is its main text colour. Choose your own.';
  else if(contrastRatio(tokens.accent,tokens.canvas)<NON_TEXT||contrastRatio(tokens.accent,tokens.surface)<NON_TEXT){notes.accent='Too pale to mark a button by itself here. Add a border-strong edge, or take a deeper version.'}
  const deeper=readable(lead,sunken,NON_TEXT+.05),strong=readable(lead,sunken,AA+.05);options.accent=[...new Set([lead,deeper,strong])];
  options['accent-text']=[...new Set([link,readable(accent,sunken,7.05)])];
  if(link!==accent)notes['accent-text']=`${accent} is too pale for small text on these surfaces, so links use a deeper version.`;
  options.canvas=[...new Set([canvas,hslToHex(h,0,.965),mix('#FFFFFF',lead,.04)])].filter(c=>light(c)>.9);
  for(const key of Object.keys(options) as Token[])if(options[key]!.length<2)delete options[key];
  notes.border='Only for decoration and grouping. Use border-strong where the edge has to be seen.';
  const checks=USES.flatMap(([token,grounds,need,label])=>grounds.map(ground=>{const ratio=contrastRatio(tokens[token],tokens[ground]);return {label,text:token,on:ground,need,ratio,passes:ratio>=need}}));
  return {tokens,notes,options,checks};
}

export type SuggestionFormat='css'|'json'|'tailwind';
export function exportSuggestion(format:SuggestionFormat,{tokens,checks}:Suggestion){
  const rows=(prefix:string)=>TOKENS.map(t=>`  --${prefix}${t}: ${tokens[t]};`).join('\n');
  if(format==='css')return `/* Proposed light theme, from Chromatic 38 */\n:root {\n${rows('')}\n}\n`;
  if(format==='tailwind')return `@import "tailwindcss";\n\n@theme {\n${rows('color-')}\n}\n`;
  return JSON.stringify({name:'Proposed light theme',tokens,checks:checks.map(c=>({...c,ratio:Number(shownRatio(c.ratio))}))},null,2);
}

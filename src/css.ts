import { contrastRatio, hexToRgb, interfaceTone, mix, readable, type Swatch } from './colorEngine.ts';

export type Mode='light'|'dark';
type Option<T extends string>=readonly (readonly [T,string,string])[];
export const SHADOWS:Option<'soft'|'crisp'|'glow'|'pressed'>=[
  ['soft','Soft','Five faint shadows stacked up, close to how daylight behaves. Use it for most things.'],
  ['crisp','Crisp','One hard edge, no blur. Looks like a sticker.'],
  ['glow','Glow','Your base colour leaks out on every side. Save it for dark pages.'],
  ['pressed','Pressed','The shadow is inside the box, as if someone pushed it into the page.']];
export const SCALES:Option<'compact'|'comfortable'|'editorial'>=[
  ['compact','Compact','Small steps and tight gaps, for screens with a lot to show. Think dashboards.'],
  ['comfortable','Comfortable','Headings stand out and the text has room. Start here if you\'re not sure.'],
  ['editorial','Editorial','Huge headings over quiet text. Good for articles, tiring in an app.']];
export const PARTS:Option<'solid'|'soft'|'outline'|'raised'>=[
  ['solid','Solid','Filled with your base colour. Hard to miss.'],
  ['soft','Soft','A light tint with stronger text in the same hue. Friendlier than solid.'],
  ['outline','Outline','Just a line and some text. Put it next to a solid button and people know which one you mean.'],
  ['raised','Raised','Solid, plus the shadow you made above.']];
export const HOVERS:Option<'shade'|'lift'|'none'>=[
  ['shade','Change shade','A shade darker or lighter under the pointer.'],
  ['lift','Lift','It rises two pixels and the shadow grows with it.'],
  ['none','Nothing','Nothing moves. The keyboard ring still shows.']];

export type Tools={
  shadow:{style:typeof SHADOWS[number][0];depth:number;strength:number;angle:number};
  type:{style:typeof SCALES[number][0];size:number;ratio:number;room:number};
  parts:{style:typeof PARTS[number][0];corner:number;line:number;ring:number;hover:typeof HOVERS[number][0]};
  dark:'device'|'attribute';
};
export const PRESETS:Record<Tools['type']['style'],Omit<Tools['type'],'style'>>={compact:{size:15,ratio:1.15,room:.8},comfortable:{size:16,ratio:1.22,room:1},editorial:{size:18,ratio:1.33,room:1.3}};
export const LIMITS={depth:[2,48],strength:[10,100],angle:[-180,180],size:[14,20],ratio:[1.1,1.4],room:[.7,1.5],corner:[0,28],line:[0,4],ring:[2,5]} as const;
export const DEFAULTS:Tools={shadow:{style:'soft',depth:18,strength:55,angle:0},type:{style:'comfortable',...PRESETS.comfortable},parts:{style:'solid',corner:10,line:1,ring:3,hover:'shade'},dark:'device'};

/** Settings from storage. Anything missing, damaged or out of range goes back to its default. */
export function readTools(text:string|null):Tools{
  let raw:Record<string,Record<string,unknown>|undefined>={};
  try{const v:unknown=JSON.parse(text??'');if(v&&typeof v==='object')raw=v as typeof raw}catch{/* nothing saved yet, or damaged */}
  const pick=<T extends string>(v:unknown,options:readonly (readonly [T,...unknown[]])[],or:T)=>options.find(([id])=>id===v)?.[0]??or;
  const num=(v:unknown,key:keyof typeof LIMITS,or:number)=>typeof v==='number'&&v>=LIMITS[key][0]&&v<=LIMITS[key][1]?v:or;
  const {shadow:s,type:t,parts:p}=raw,d=DEFAULTS;
  return {
    shadow:{style:pick(s?.style,SHADOWS,d.shadow.style),depth:num(s?.depth,'depth',d.shadow.depth),strength:num(s?.strength,'strength',d.shadow.strength),angle:num(s?.angle,'angle',d.shadow.angle)},
    type:{style:pick(t?.style,SCALES,d.type.style),size:num(t?.size,'size',d.type.size),ratio:num(t?.ratio,'ratio',d.type.ratio),room:num(t?.room,'room',d.type.room)},
    parts:{style:pick(p?.style,PARTS,d.parts.style),corner:num(p?.corner,'corner',d.parts.corner),line:num(p?.line,'line',d.parts.line),ring:num(p?.ring,'ring',d.parts.ring),hover:pick(p?.hover,HOVERS,d.parts.hover)},
    dark:(raw.dark as unknown)==='attribute'?'attribute':'device',
  };
}

const n=(v:number,places=2)=>Number(v.toFixed(places))+0; // + 0 turns -0 into 0
const px=(v:number)=>n(v)?`${n(v)}px`:'0';
type Vars=(readonly [string,string])[];

/** The colours the parts use. Text reaches 4.5:1 and edges 3:1 wherever they are placed. */
export function partColours(palette:readonly Swatch[],mode:Mode){
  const t=interfaceTone(palette,mode),soft=mix(t.surface,t.primary,.16),softHover=mix(t.surface,t.primary,.26);
  const on=(need:number,grounds:string[],wanted:string)=>[...grounds.map(g=>readable(wanted,g,need+.1)),t.fg].find(c=>grounds.every(g=>contrastRatio(c,g)>=need))??t.fg;
  return {background:t.bg,surface:t.surface,text:t.fg,border:mix(t.surface,t.fg,.14),'field-line':on(3,[t.bg,t.surface],mix(t.surface,t.fg,.4)),primary:t.primary,'primary-hover':t.primaryHover,'on-primary':t.onPrimary,
    soft,'soft-hover':softHover,'on-soft':on(4.5,[soft,softHover],t.primary),link:on(4.5,[t.bg,t.surface,soft],t.primary),focus:on(3,[t.bg,t.surface],t.primary)};
}

/** One shadow. `size` scales it, so small, medium and large stay one family. */
export function shadow({style,depth,strength,angle}:Tools['shadow'],primary:string,mode:Mode,size=1){
  const d=depth*size,turn=angle*Math.PI/180,x=-Math.sin(turn)*d,y=Math.cos(turn)*d,k=strength/100,dark=mode==='dark';
  const ink=(hex:string,alpha:number)=>{const {r,g,b}=hexToRgb(hex);return `rgb(${r} ${g} ${b} / ${n(Math.min(1,alpha)*100,1)}%)`},shade=mix(primary,'#000000',dark?.9:.7);
  switch(style){
    case 'soft':return [1,2,3,4,5].map(i=>{const t=(i/5)**2;return `${px(x*t)} ${px(y*t)} ${px(d*t*1.8)} ${ink(shade,k*(dark?.42:.17))}`}).join(', ');
    case 'crisp':return `${px(x*.5)} ${px(y*.5)} 0 ${ink(dark?mix(primary,'#000000',.35):shade,k)}`; // black would vanish on a dark page
    case 'glow':return `0 0 ${px(d*.5)} ${ink(primary,k*.6)}, 0 0 ${px(d*1.8)} ${ink(primary,k*.4)}`;
    case 'pressed':return `inset ${px(x*.3)} ${px(y*.3)} ${px(d*.5)} ${ink(shade,k*(dark?1:.5))}, inset ${px(-x*.1)} ${px(-y*.1)} ${px(d*.15)} ${ink('#FFFFFF',k*(dark?.12:.8))}`;
  }
}
const shadowVars=(s:Tools['shadow'],primary:string,mode:Mode):Vars=>([['sm',.35],['md',1],['lg',2]] as const).map(([name,size])=>[`shadow-${name}`,shadow(s,primary,mode,size)]);

const NARROW=360,WIDE=1240;
export type Step={name:string;min:number;max:number;leading:number};
/** Text sizes in pixels on a phone and on a wide screen. Phones get smaller steps, so headings still fit. */
export function textSteps({size,ratio}:Tools['type']):Step[]{
  return ['sm','base','lg','xl','2xl','3xl','4xl'].map((name,i)=>{
    const step=i-1,min=Math.max(12,size*(1+(ratio-1)*.6)**step);
    return {name,min,max:Math.max(min,size*1.1*ratio**step),leading:step<1?1.6:n(Math.max(1.05,1.45-step*.09))};
  });
}
/** Gaps in pixels. Small ones stay put; large ones shrink on phones. */
export const spaceSteps=({room}:Tools['type']):Step[]=>[1,2,3,4,6,8,12,16].map(k=>({name:`${k}`,min:k*4*room*(k>=6?.7:1),max:k*4*room,leading:1}));
export const sizeAt=({min,max}:Step,width:number)=>min+(max-min)*Math.min(1,Math.max(0,(width-NARROW)/(WIDE-NARROW)));
/** Grows from `min` to `max` between a phone and a wide screen. The rem part keeps browser zoom and text-size settings working. */
function fluid({min,max}:Step){
  if(max-min<.05)return `${n(min/16,3)}rem`;
  const slope=(max-min)/(WIDE-NARROW);
  return `clamp(${n(min/16,3)}rem, ${n((min-slope*NARROW)/16,3)}rem + ${n(slope*100,3)}vw, ${n(max/16,3)}rem)`;
}
const typeVars=(t:Tools['type']):Vars=>[...textSteps(t).flatMap(s=>[[`text-${s.name}`,fluid(s)],[`leading-${s.name}`,`${s.leading}`]] as const),...spaceSteps(t).map(s=>[`space-${s.name}`,fluid(s)] as const)];

function partRules({style,line,ring,hover}:Tools['parts'],scope=''){
  const edge=style==='outline'?Math.max(1,line):line,name=(s:string)=>`${scope}${s}`;
  const look={solid:['primary','on-primary','primary','primary-hover'],raised:['primary','on-primary','primary','primary-hover'],soft:['soft','on-soft','soft','soft-hover'],outline:['','link','link','soft']}[style];
  const over=hover==='shade'?[`background: var(--color-${look[3]})`]:hover==='lift'?['transform: translateY(-2px)','box-shadow: var(--shadow-md)']:[];
  const rule=(selector:string,lines:string[])=>lines.length?`${selector} {\n${lines.map(l=>`  ${l};`).join('\n')}\n}`:'';
  const state=(part:string,pseudo:string)=>scope?`${name(part)}:is(${pseudo}, [data-state="${pseudo.slice(1)}"])`:`${part}${pseudo}`; // the page shows each state side by side
  return [
    rule(name('.ui-button'),['display: inline-flex','align-items: center','justify-content: center','gap: 0.5rem','min-height: 2.75rem','padding: 0.5rem 1.25rem',`border: ${px(edge)} solid var(--color-${look[2]})`,'border-radius: var(--radius)',`background: ${look[0]?`var(--color-${look[0]})`:'transparent'}`,`color: var(--color-${look[1]})`,...(style==='raised'?['box-shadow: var(--shadow-sm)']:[]),'font: inherit','font-weight: 600','text-decoration: none','cursor: pointer','transition: background-color 0.18s, box-shadow 0.18s, transform 0.18s']),
    rule(`${state('.ui-button',':hover')}`,over),
    rule(`${state('.ui-button',':focus-visible')},\n${state('.ui-input',':focus-visible')}`,[`outline: ${px(ring)} solid var(--color-focus)`,'outline-offset: 2px']),
    rule(name('.ui-button:disabled'),['opacity: 0.5','transform: none','cursor: not-allowed']),
    rule(name('.ui-input'),['box-sizing: border-box','width: 100%','min-height: 2.75rem','padding: 0.5rem 0.85rem',`border: ${px(Math.max(1,line))} solid var(--color-field-line)`,'border-radius: var(--radius)','background: var(--color-surface)','color: var(--color-text)','font: inherit']),
    rule(name('.ui-card'),['padding: 1.5rem',`border: ${px(line)} solid var(--color-border)`,'border-radius: calc(var(--radius) * 1.5)','background: var(--color-surface)','color: var(--color-text)',...(style==='outline'?[]:['box-shadow: var(--shadow-md)'])]),
    `@media (prefers-reduced-motion: reduce) {\n  ${name('.ui-button')} { transition: none; }\n}`,
  ].filter(Boolean).join('\n\n');
}

const block=(selector:string,vars:Vars,indent='')=>`${indent}${selector} {\n${vars.map(([k,v])=>`${indent}  --${k}: ${v};`).join('\n')}\n${indent}}`;
const modeVars=(tools:Tools,palette:readonly Swatch[],mode:Mode,colours:boolean):Vars=>[...(colours?Object.entries(partColours(palette,mode)).map(([k,v])=>[`color-${k}`,v] as const):[]),...shadowVars(tools.shadow,palette[0].hex,mode)];

export type Piece='shadow'|'type'|'parts'|'all';
/** CSS to paste into a website. Each piece works without the others. */
export function toolCss(piece:Piece,tools:Tools,palette:readonly Swatch[]){
  if(piece==='type')return `${block(':root',typeVars(tools.type))}\n`;
  const parts=piece!=='shadow',light=modeVars(tools,palette,'light',parts),dark=modeVars(tools,palette,'dark',parts);
  const root:Vars=[...light,...(parts?[['radius',px(tools.parts.corner)] as const]:[]),...(piece==='all'?typeVars(tools.type):[])];
  const night=tools.dark==='device'?`@media (prefers-color-scheme: dark) {\n${block(':root',dark,'  ')}\n}`:block('[data-theme="dark"]',dark);
  return `${[block(':root',root),night,...(parts?[partRules(tools.parts)]:[])].join('\n\n')}\n`;
}
/** The same rules, kept inside `scope` and in one mode, so the page can show exactly what will be copied. */
export const demoCss=(tools:Tools,palette:readonly Swatch[],mode:Mode,scope:string)=>`${block(scope,[...modeVars(tools,palette,mode,true),['radius',px(tools.parts.corner)]])}\n${partRules(tools.parts,`${scope} `)}`;

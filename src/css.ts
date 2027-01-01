import { dice } from './art.ts';
import { fontImport, fontOf, FONTS, fontStack, type Fonts } from './pairs.ts';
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
export const PATTERNS:Option<'stripes'|'dots'|'grid'|'checks'>=[
  ['stripes','Stripes','Lines at any angle. Thin and faint, they fill an empty panel without shouting.'],
  ['dots','Dots','Every other row shifts half a step, like a polka dot shirt.'],
  ['grid','Grid','Graph paper. Turn it a little and it becomes a trellis.'],
  ['checks','Checks','A chessboard. It gets loud fast, so keep the strength low.']];
export const SHAPES:Option<'blob'|'wave'|'layers'>=[
  ['blob','Blob','A wobbly circle. Put it behind a photo, or give the photo this class to cut it to shape.'],
  ['wave','Wave','A curved edge for the bottom of a section.'],
  ['layers','Layered waves','Three waves. The ones behind are fainter, so it reads as depth.']];

export const MOTIONS:Option<'swift'|'smooth'|'bouncy'|'steady'>=[
  ['swift','Swift','Jumps off the line, then settles. Right for menus and buttons.'],
  ['smooth','Smooth','Eases in and out. Calm, and better a little slower.'],
  ['bouncy','Bouncy','Overshoots, then comes back. Fun once, annoying on every click.'],
  ['steady','Steady','The same speed all the way. It feels like a machine, so keep it for progress bars.']];

export type Tools={
  shadow:{style:typeof SHADOWS[number][0];depth:number;strength:number;angle:number};
  type:{style:typeof SCALES[number][0];size:number;ratio:number;room:number};
  parts:{style:typeof PARTS[number][0];corner:number;line:number;ring:number;hover:typeof HOVERS[number][0]};
  pattern:{style:typeof PATTERNS[number][0];gap:number;thick:number;turn:number;strength:number;colour:number};
  shape:{style:typeof SHAPES[number][0];bends:number;swing:number;tall:number;seed:number;colour:number};
  fonts:Fonts;
  motion:{style:typeof MOTIONS[number][0];speed:number;travel:number;bounce:number;stagger:number};
  dark:'device'|'attribute';
};
export const PRESETS:Record<Tools['type']['style'],Omit<Tools['type'],'style'>>={compact:{size:15,ratio:1.15,room:.8},comfortable:{size:16,ratio:1.22,room:1},editorial:{size:18,ratio:1.33,room:1.3}};
/** How thick each pattern starts: what suits a stripe would fill a grid in. */
export const THICK:Record<Tools['pattern']['style'],number>={stripes:50,dots:35,grid:8,checks:50};
/** Where the Tools page keeps its settings in this browser. */
export const KEY='chromatic38-tools';
/** A speed that suits each kind of movement. */
export const SPEED:Record<Tools['motion']['style'],number>={swift:220,smooth:380,bouncy:460,steady:300};
export const LIMITS={depth:[2,48],strength:[10,100],angle:[-180,180],size:[14,20],ratio:[1.1,1.4],room:[.7,1.5],corner:[0,28],line:[0,4],ring:[2,5],gap:[8,80],thick:[5,70],turn:[0,180],bends:[3,9],swing:[10,100],tall:[40,240],seed:[0,1e6],colour:[0,7],speed:[80,900],travel:[0,80],bounce:[0,100],stagger:[0,200]} as const;
export const DEFAULTS:Tools={shadow:{style:'soft',depth:18,strength:55,angle:0},type:{style:'comfortable',...PRESETS.comfortable},parts:{style:'solid',corner:10,line:1,ring:3,hover:'shade'},pattern:{style:'stripes',gap:24,thick:50,turn:45,strength:20,colour:0},shape:{style:'blob',bends:6,swing:50,tall:140,seed:7,colour:0},fonts:{heading:'system',body:'system'},motion:{style:'swift',speed:220,travel:16,bounce:50,stagger:60},dark:'device'};

/** Settings from storage. Anything missing, damaged or out of range goes back to its default. */
export function readTools(text:string|null):Tools{
  let raw:Record<string,Record<string,unknown>|undefined>={};
  try{const v:unknown=JSON.parse(text??'');if(v&&typeof v==='object')raw=v as typeof raw}catch{/* nothing saved yet, or damaged */}
  const pick=<T extends string>(v:unknown,options:readonly (readonly [T,...unknown[]])[],or:T)=>options.find(([id])=>id===v)?.[0]??or;
  const num=(v:unknown,key:keyof typeof LIMITS,or:number)=>typeof v==='number'&&v>=LIMITS[key][0]&&v<=LIMITS[key][1]?v:or;
  const whole=(v:unknown,key:keyof typeof LIMITS,or:number)=>Math.round(num(v,key,or));
  const {shadow:s,type:t,parts:p,pattern:m,shape:f,fonts:w,motion:g}=raw,d=DEFAULTS,names=FONTS.map(x=>[x.id] as const);
  return {
    shadow:{style:pick(s?.style,SHADOWS,d.shadow.style),depth:num(s?.depth,'depth',d.shadow.depth),strength:num(s?.strength,'strength',d.shadow.strength),angle:num(s?.angle,'angle',d.shadow.angle)},
    type:{style:pick(t?.style,SCALES,d.type.style),size:num(t?.size,'size',d.type.size),ratio:num(t?.ratio,'ratio',d.type.ratio),room:num(t?.room,'room',d.type.room)},
    parts:{style:pick(p?.style,PARTS,d.parts.style),corner:num(p?.corner,'corner',d.parts.corner),line:num(p?.line,'line',d.parts.line),ring:num(p?.ring,'ring',d.parts.ring),hover:pick(p?.hover,HOVERS,d.parts.hover)},
    pattern:{style:pick(m?.style,PATTERNS,d.pattern.style),gap:num(m?.gap,'gap',d.pattern.gap),thick:num(m?.thick,'thick',d.pattern.thick),turn:num(m?.turn,'turn',d.pattern.turn),strength:num(m?.strength,'strength',d.pattern.strength),colour:whole(m?.colour,'colour',d.pattern.colour)},
    shape:{style:pick(f?.style,SHAPES,d.shape.style),bends:whole(f?.bends,'bends',d.shape.bends),swing:num(f?.swing,'swing',d.shape.swing),tall:num(f?.tall,'tall',d.shape.tall),seed:whole(f?.seed,'seed',d.shape.seed),colour:whole(f?.colour,'colour',d.shape.colour)},
    fonts:{heading:pick(w?.heading,names,d.fonts.heading),body:pick(w?.body,names.filter(([id])=>fontOf(id).reads),d.fonts.body)},
    motion:{style:pick(g?.style,MOTIONS,d.motion.style),speed:num(g?.speed,'speed',d.motion.speed),travel:num(g?.travel,'travel',d.motion.travel),bounce:num(g?.bounce,'bounce',d.motion.bounce),stagger:num(g?.stagger,'stagger',d.motion.stagger)},
    dark:(raw.dark as unknown)==='attribute'?'attribute':'device',
  };
}

/** The order of settings in a link. Only ever add to the end, or links already shared will change. */
const IN_LINK=['dark','shadow.style','shadow.depth','shadow.strength','shadow.angle','type.style','type.size','type.ratio','type.room','parts.style','parts.corner','parts.line','parts.ring','parts.hover',
  'pattern.style','pattern.gap','pattern.thick','pattern.turn','pattern.strength','pattern.colour','shape.style','shape.bends','shape.swing','shape.tall','shape.seed','shape.colour','fonts.heading','fonts.body','motion.style','motion.speed','motion.travel','motion.bounce','motion.stagger'].map(k=>k.split('.'));
export const encodeTools=(tools:Tools)=>IN_LINK.map(([group,key])=>{const at=(tools as Record<string,unknown>)[group];return String(key?(at as Record<string,unknown>)[key]:at)}).join('_');
/** The settings in a link, or null if it has none. It can come from anyone, so it gets the same checks as storage. */
export function decodeTools(query:string):Tools|null{
  const text=new URLSearchParams(query).get('tools');if(!text)return null;
  const raw:Record<string,unknown>={},parts=text.split('_');
  IN_LINK.forEach(([group,key],i)=>{const v=parts[i];if(!v)return;const value=/^-?[\d.]+$/.test(v)?Number(v):v;if(key)raw[group]={...raw[group] as object,[key]:value};else raw[group]=value});
  return readTools(JSON.stringify(raw));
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

/** A palette colour by position. A smaller palette starts again from its first colour. */
export const inkAt=(palette:readonly Swatch[],i:number)=>palette[i%palette.length].hex;
/** The two colours of a pattern. The marks are blended into the page here, so the CSS needs no opacity. */
export function patternColours({strength,colour}:Tools['pattern'],palette:readonly Swatch[],mode:Mode){
  const back=interfaceTone(palette,mode).bg;return {pattern:back,'pattern-ink':mix(back,inkAt(palette,colour),strength/100)};
}
function patternRule({style,gap,thick,turn}:Tools['pattern'],scope=''){
  const ink='var(--color-pattern-ink)',wide=Math.max(1,gap*thick/100),soft=turn%90?1:0; // slanted edges look jagged without a pixel of blur
  const lines=(angle:number)=>`repeating-linear-gradient(${n(angle)}deg, ${ink} 0 ${px(wide)}, transparent ${px(wide+soft)} ${px(gap-soft)}, ${ink} ${px(gap)})`;
  const dot=`radial-gradient(circle, ${ink} ${px(wide/2)}, transparent ${px(wide/2+1)})`,tile=`${px(gap)} ${px(gap)}`;
  const layers={stripes:[lines(turn)],grid:[lines(turn),lines(turn+90)],dots:[`${dot} 0 0 / ${tile}`,`${dot} ${px(gap/2)} ${px(gap/2)} / ${tile}`],
    checks:[`conic-gradient(${ink} 25%, transparent 0 50%, ${ink} 0 75%, transparent 0) 0 0 / ${px(gap*2)} ${px(gap*2)}`]}[style];
  return `${scope}.ui-pattern {\n  background: ${layers.join(',\n    ')};\n  background-color: var(--color-pattern);\n}`;
}

type Point=readonly [number,number];
const at=(...p:number[])=>p.map(v=>n(v,1)).join(' ');
/** A closed curve through points around a circle, stretched to fill a 200 by 200 box. */
function blobPath({bends,swing,seed}:Tools['shape']){
  const r=dice(seed),p=Array.from({length:bends},(_,i):Point=>{const turn=(i+(r()-.5)*.5*swing/100)/bends*Math.PI*2,far=1-swing/100*.55*r();return [Math.cos(turn)*far,Math.sin(turn)*far]});
  const slice=Math.PI*2/bends,k=2/3*Math.tan(slice/4)/Math.sin(slice); // handles that make a true circle when the swing is 0
  const curves=p.map((a,i)=>{const before=p[(i+bends-1)%bends],b=p[(i+1)%bends],after=p[(i+2)%bends];
    return [a,[a[0]+(b[0]-before[0])*k,a[1]+(b[1]-before[1])*k],[b[0]-(after[0]-a[0])*k,b[1]-(after[1]-a[1])*k],b] as const});
  const along=curves.flatMap(c=>Array.from({length:24},(_,i)=>{const t=i/24,u=1-t;return [0,1].map(x=>u*u*u*c[0][x]+3*u*u*t*c[1][x]+3*u*t*t*c[2][x]+t*t*t*c[3][x])}));
  const fit=(x:0|1)=>{const all=along.map(q=>q[x]),low=Math.min(...all),high=Math.max(...all);return (v:number)=>1+(v-low)/(high-low)*198},fx=fit(0),fy=fit(1),place=(q:Point)=>at(fx(q[0]),fy(q[1]));
  return `M${place(p[0])}${curves.map(c=>`C${c.slice(1).map(place).join(' ')}`).join('')}Z`;
}
/** Waves across a 1200 by 200 box, filled down to its bottom edge. The curve is flat at every bend, so it never leaves the box. */
function wavePath({bends,swing}:Tools['shape'],r:()=>number,top:number,room:number){
  const tall=room*swing/100,up=r()<.5?0:1,p=Array.from({length:bends+1},(_,i):Point=>[(i+(i&&i<bends?(r()-.5)*.5:0))/bends*1200,top+tall*((i+up)%2?.65+r()*.35:r()*.35)]);
  return `M${at(...p[0])}${p.slice(1).map((b,i)=>{const a=p[i],half=(a[0]+b[0])/2;return `C${at(half,a[1],half,b[1],...b)}`}).join('')}L1200 200L0 200Z`;
}
/** The shape as an SVG file. It stretches to whatever box it is put in. */
export function shapeSvg(shape:Tools['shape'],hex='#000'){
  const r=dice(shape.seed),blob=shape.style==='blob';
  const paths=blob?[[blobPath(shape),1] as const]:shape.style==='wave'?[[wavePath(shape,r,2,180),1] as const]:[.35,.6,1].map((fade,i)=>[wavePath(shape,r,2+i*40,100),fade] as const);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${blob?200:1200} 200" preserveAspectRatio="none" fill="${hex}">${paths.map(([d,fade])=>`<path d="${d}"${fade<1?` opacity="${fade}"`:''}/>`).join('')}</svg>`;
}
const shapeVars=(shape:Tools['shape'],palette:readonly Swatch[]):Vars=>[['color-shape',inkAt(palette,shape.colour)],['shape',`url("data:image/svg+xml,${shapeSvg(shape).replace(/"/g,"'").replace(/[<>#]/g,encodeURIComponent)}")`]];
function shapeRule({style,tall}:Tools['shape'],scope=''){
  const fit='var(--shape) center / 100% 100% no-repeat';
  const size=style==='blob'?'aspect-ratio: 1':`height: clamp(${px(tall/2)}, ${n(tall/WIDE*100)}vw, ${px(tall)});\n  margin-bottom: -1px`; // browsers can leave a hairline under it
  return `${scope}.ui-shape {\n  ${size};\n  background: var(--color-shape);\n  -webkit-mask: ${fit};\n  mask: ${fit};\n}`;
}

const easing=({style,bounce}:Tools['motion'])=>({swift:'cubic-bezier(0.2, 0.8, 0.2, 1)',smooth:'cubic-bezier(0.45, 0, 0.25, 1)',bouncy:`cubic-bezier(0.34, ${n(1+bounce/100*1.3)}, 0.64, 1)`,steady:'linear'}[style]);
const motionVars=(m:Tools['motion']):Vars=>[['speed',`${n(m.speed)}ms`],['ease-ui',easing(m)]];
/** People who ask their device for less motion get a plain fade, and buttons that change at once. */
const motionRule=({travel,stagger}:Tools['motion'],scope='')=>`${scope}.ui-button {\n  transition-duration: var(--speed);\n  transition-timing-function: var(--ease-ui);\n}\n\n${scope}.ui-enter {\n  animation: ui-enter var(--speed) var(--ease-ui) calc(var(--order, 0) * ${n(stagger)}ms) both;\n}\n\n@keyframes ui-enter {\n  from { opacity: 0; transform: translateY(${px(travel)}); }\n}\n\n@keyframes ui-fade {\n  from { opacity: 0; }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  ${scope}.ui-button { transition: none; }\n  ${scope}.ui-enter { animation-name: ui-fade; }\n}`;

const block=(selector:string,vars:Vars,indent='')=>`${indent}${selector} {\n${vars.map(([k,v])=>`${indent}  --${k}: ${v};`).join('\n')}\n${indent}}`;
const fontVars=({heading,body}:Fonts):Vars=>[['font-heading',fontStack(heading)],['font-body',fontStack(body)],['weight-heading',`${fontOf(heading).weight}`]];
const fontRule=(scope='')=>`${scope?scope.trim():'body'} {\n  font-family: var(--font-body);\n}\n\n${scope?`${scope}:is(h1, h2, h3)`:'h1, h2, h3'} {\n  font-family: var(--font-heading);\n  font-weight: var(--weight-heading);\n}`;

export type Piece='shadow'|'fonts'|'type'|'parts'|'pattern'|'shape'|'motion'|'all';
/** Whatever differs between light and dark in a piece. */
function modeVars(piece:Piece,tools:Tools,palette:readonly Swatch[],mode:Mode):Vars{
  const has=(...names:Piece[])=>piece==='all'||names.includes(piece),colours={...(has('parts')?partColours(palette,mode):{}),...(has('pattern')?patternColours(tools.pattern,palette,mode):{})};
  return [...Object.entries(colours).map(([k,v])=>[`color-${k}`,v] as const),...(has('shadow','parts')?shadowVars(tools.shadow,palette[0].hex,mode):[])];
}
/** Whatever is the same in both. */
function sharedVars(piece:Piece,tools:Tools,palette:readonly Swatch[]):Vars{
  const has=(name:Piece)=>piece==='all'||name===piece;
  return [...(has('parts')?[['radius',px(tools.parts.corner)] as const]:[]),...(has('fonts')?fontVars(tools.fonts):[]),...(has('type')?typeVars(tools.type):[]),...(has('shape')?shapeVars(tools.shape,palette):[]),...(has('motion')?motionVars(tools.motion):[])];
}
const rules=(piece:Piece,tools:Tools,scope='')=>[piece==='fonts'||piece==='all'?fontRule(scope):'',piece==='parts'||piece==='all'?partRules(tools.parts,scope):'',piece==='pattern'||piece==='all'?patternRule(tools.pattern,scope):'',piece==='shape'||piece==='all'?shapeRule(tools.shape,scope):'',piece==='motion'||piece==='all'?motionRule(tools.motion,scope):''].filter(Boolean);

/** CSS to paste into a website. Each piece works without the others. `fetched` is false for a page that carries its own fonts. */
export function toolCss(piece:Piece,tools:Tools,palette:readonly Swatch[],fetched=true){
  const light=modeVars(piece,tools,palette,'light'),dark=modeVars(piece,tools,palette,'dark');
  const night=!dark.length?[]:[tools.dark==='device'?`@media (prefers-color-scheme: dark) {\n${block(':root',dark,'  ')}\n}`:block('[data-theme="dark"]',dark)];
  const load=fetched&&(piece==='fonts'||piece==='all')?fontImport(tools.fonts):'';
  return `${[...(load?[load]:[]),block(':root',[...light,...sharedVars(piece,tools,palette)]),...night,...rules(piece,tools)].join('\n\n')}\n`;
}
/** The same piece for Tailwind 4: colours, text, fonts, shadows and gaps become utilities, such as `bg-primary`, `shadow-md` and `p-gap-4`. */
export function toolTailwind(piece:Piece,tools:Tools,palette:readonly Swatch[]){
  const light=modeVars(piece,tools,palette,'light'),dark=modeVars(piece,tools,palette,'dark'),shared=sharedVars(piece,tools,palette),theme:Vars[number][]=[],root:Vars[number][]=[];
  const lifted=(vars:Vars):Vars=>vars.map(([k,v])=>[k.replace(/^shadow-/,'elevation-'),v] as const); // Tailwind writes a shadow's value into the utility, so dark mode has to change a variable inside it
  for(const [k,v] of [...light,...shared]){
    if(k.startsWith('shadow-')){theme.push([k,`var(--${k.replace('shadow-','elevation-')})`]);root.push([k.replace('shadow-','elevation-'),v])}
    else if(k.startsWith('leading-'))theme.push([`text-${k.slice(8)}--line-height`,v]);
    else if(k.startsWith('space-'))theme.push([`spacing-gap-${k.slice(6)}`,v]);
    else if(k==='radius'){theme.push(['radius-ui','var(--radius)']);root.push([k,v])}
    else (/^(color|text|font|ease)-/.test(k)?theme:root).push([k,v]);
  }
  const load=piece==='fonts'||piece==='all'?fontImport(tools.fonts):'',made=rules(piece,tools).join('\n\n');
  const night=!dark.length?'':tools.dark==='device'?`@media (prefers-color-scheme: dark) {\n${block(':root',lifted(dark),'  ')}\n}`:block('[data-theme="dark"]',lifted(dark));
  return `${[[load,'@import "tailwindcss";'].filter(Boolean).join('\n'),night&&tools.dark==='attribute'?'@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));':'',theme.length?block('@theme static',theme):'',root.length?block(':root',root):'',night,made&&`@layer components {\n${made.replace(/^(?=.)/gm,'  ')}\n}`].filter(Boolean).join('\n\n')}\n`;
}
/** The same rules, kept inside `scope` and in one mode, so the page can show exactly what will be copied. */
export const demoCss=(tools:Tools,palette:readonly Swatch[],mode:Mode,scope:string)=>[block(scope,[...modeVars('all',tools,palette,mode),...sharedVars('all',tools,palette)]),...rules('all',tools,`${scope} `)].join('\n');

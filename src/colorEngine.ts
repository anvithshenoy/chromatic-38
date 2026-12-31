export type HSV = { h: number; s: number; v: number };
export type Harmony = 'chromatic38' | 'monochromatic' | 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic';
export type Swatch = { role: string; hex: string; locked?: boolean };

export const HARMONIES: { id: Harmony; name: string; description: string }[] = [
  { id: 'chromatic38', name: 'Chromatic 38', description: 'The signature 38% hue, saturation and brightness method.' },
  { id: 'monochromatic', name: 'Monochromatic', description: 'One hue with a range of tonal variations.' },
  { id: 'complementary', name: 'Complementary', description: 'Opposing hues for strong visual contrast.' },
  { id: 'analogous', name: 'Analogous', description: 'Neighbouring hues for a cohesive feel.' },
  { id: 'triadic', name: 'Triadic', description: 'Three evenly spaced hues with balanced variety.' },
  { id: 'split', name: 'Split complementary', description: 'A base hue plus two neighbours of its complement.' },
  { id: 'tetradic', name: 'Tetradic', description: 'Two complementary pairs for a rich palette.' },
];

export function normalizeHex(input: string): string | null {
  const value = input.trim().replace(/^#/,'');
  if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return null;
  const full = value.length === 3 ? [...value].map(c => c+c).join('') : value;
  return `#${full.toUpperCase()}`;
}
export function hexToRgb(hex: string) {
  const n = parseInt(normalizeHex(hex)!.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
export function rgbToHex(r: number, g: number, b: number) {
  return `#${[r,g,b].map(v => Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('').toUpperCase()}`;
}
export function hexToHsl(hex: string) {
  const {r:rr,g:gg,b:bb}=hexToRgb(hex); const r=rr/255,g=gg/255,b=bb/255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min; let h=0; const l=(max+min)/2;
  const s=d===0?0:d/(1-Math.abs(2*l-1));
  if(d){ if(max===r) h=((g-b)/d)%6; else if(max===g) h=(b-r)/d+2; else h=(r-g)/d+4; h*=60; if(h<0)h+=360; }
  return {h,s,l};
}
export function hslToHex(h:number,s:number,l:number) {
  h=((h%360)+360)%360; s=Math.max(0,Math.min(1,s)); l=Math.max(0,Math.min(1,l));
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2; let r=0,g=0,b=0;
  if(h<60)[r,g,b]=[c,x,0]; else if(h<120)[r,g,b]=[x,c,0]; else if(h<180)[r,g,b]=[0,c,x]; else if(h<240)[r,g,b]=[0,x,c]; else if(h<300)[r,g,b]=[x,0,c]; else [r,g,b]=[c,0,x];
  return rgbToHex((r+m)*255,(g+m)*255,(b+m)*255);
}
export function hexToHsv(hex:string):HSV {
  const {h,s,l}=hexToHsl(hex),v=l+s*Math.min(l,1-l);
  return {h,s:v?2*(1-l/v):0,v};
}
export function hsvToHex({h,s,v}:HSV) {
  const l=v*(1-s/2),m=Math.min(l,1-l);
  return hslToHex(h,m?(v-l)/m:0,l);
}
const rotate=(h:number,d:number)=>((h+d)%360+360)%360;
export function generatePalette(baseInput:string, harmony:Harmony, size=5): Swatch[] {
  const base=normalizeHex(baseInput)||'#2477F2'; const {h,s,l}=hexToHsl(base);
  let hues:number[]; let roles:string[];
  switch(harmony){
    case 'chromatic38': return [
      {role:'Main',hex:base},{role:'Accent',hex:hslToHex(rotate(h,-136.8),s,l)},{role:'Light',hex:hslToHex(h,s*.38,Math.min(.94,l+.30))},{role:'Dark',hex:hslToHex(h,s,Math.max(.06,l*.38))}
    ];
    case 'monochromatic': hues=Array(size).fill(h); roles=['Base','Mist','Soft','Shade','Deep','Tone','Ink','Tint']; return Array.from({length:size},(_,i)=>({role:roles[i]||`Tone ${i+1}`,hex:hslToHex(h,Math.max(.12,s*(.45+i*.11)),.94-i*(.82/Math.max(1,size-1)))}));
    case 'complementary': hues=[h,rotate(h,180)]; roles=['Base','Complement']; break;
    case 'analogous': hues=[rotate(h,-60),rotate(h,-30),h,rotate(h,30),rotate(h,60)]; roles=['Analogous −2','Analogous −1','Base','Analogous +1','Analogous +2']; break;
    case 'triadic': hues=[h,rotate(h,120),rotate(h,240)]; roles=['Base','Triad 2','Triad 3']; break;
    case 'split': hues=[h,rotate(h,150),rotate(h,210)]; roles=['Base','Split 1','Split 2']; break;
    case 'tetradic': hues=[h,rotate(h,90),rotate(h,180),rotate(h,270)]; roles=['Base','Tetrad 2','Complement','Tetrad 4']; break;
  }
  const count=Math.min(size,hues!.length); return hues!.slice(0,count).map((hue,index)=>({role:roles![index],hex:hslToHex(hue,s,l)}));
}
export function contrastRatio(a:string,b:string){
  const lum=(hex:string)=>{const c=Object.values(hexToRgb(hex)).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};
  const x=lum(a),y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function hexToOklab(hex:string){
  const [r,g,b]=Object.values(hexToRgb(hex)).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return {L:.2104542553*l+.793617785*m-.0040720468*s,a:1.9779984951*l-2.428592205*m+.4505937099*s,b:.0259040371*l+.7827717662*m-.808675766*s};
}
export function oklabDistance(x:string,y:string){const p=hexToOklab(x),q=hexToOklab(y);return Math.hypot(p.L-q.L,p.a-q.a,p.b-q.b)}
/** White or black always reaches 4.5:1; a softer near-black would not. */
export const inkOn=(hex:string)=>contrastRatio(hex,'#FFFFFF')>=contrastRatio(hex,'#000000')?'#FFFFFF':'#000000';
/** Maps a palette to website roles. Roles named by a scan are kept; anything missing is derived so that text stays readable. */
export function siteTheme(colors:Swatch[]){
  const role=(pattern:RegExp)=>colors.find(c=>pattern.test(c.role))?.hex;
  const byLight=colors.map(c=>({hex:c.hex,...hexToHsl(c.hex)})).sort((x,y)=>x.l-y.l),dark=byLight[0],light=byLight[byLight.length-1];
  const background=role(/page background/i)??hslToHex(light.h,Math.min(light.s,.5),.965);
  const wanted=role(/text/i)??hslToHex(dark.h,Math.min(dark.s,.6),Math.min(dark.l,.13));
  const text=contrastRatio(wanted,background)>=4.5?wanted:inkOn(background);
  const primary=role(/button|brand|link/i)??colors[0].hex,p=hexToOklab(primary);
  const shift=(hex:string)=>{const c=hexToOklab(hex);return Math.hypot(c.a-p.a,c.b-p.b)};
  const accent=colors.reduce((best,c)=>shift(c.hex)>shift(best)?c.hex:best,primary);
  return {background,text,primary,accent};
}
export type Tone={bg:string;fg:string;surface:string;surfaceStrong:string;primary:string;primaryHover:string;onPrimary:string};
/** Chromatic 38's own colours, taken from the palette. The theme only sets how light the backgrounds are: `primary` is the palette's own colour in both. */
export function interfaceTone(colors:readonly Swatch[],mode:'light'|'dark'):Tone {
  const primary=colors[0].hex,{h,s,l}=hexToHsl(primary),dark=mode==='dark',tint=(sat:number,light:number)=>hslToHex(h,Math.min(s,sat),light),onPrimary=inkOn(primary);
  return {bg:dark?tint(.5,.055):tint(.6,.94),fg:dark?tint(.4,.95):tint(.5,.08),surface:dark?tint(.4,.1):tint(.6,.985),surfaceStrong:dark?tint(.35,.18):tint(.45,.87),
    primary,onPrimary,primaryHover:hslToHex(h,s,Math.min(1,Math.max(0,l+(onPrimary==='#FFFFFF'?-.06:.06))))};
}
export function toneCss(colors:readonly Swatch[]){
  const rule=(selector:string,t:Tone)=>`${selector}{--bg:${t.bg};--fg:${t.fg};--surface:${t.surface};--surface-strong:${t.surfaceStrong};--primary:${t.primary};--primary-hover:${t.primaryHover};--on-primary:${t.onPrimary}}`;
  return rule(':root',interfaceTone(colors,'light'))+rule('[data-theme=dark],.hero,.topbar[data-over-hero]',interfaceTone(colors,'dark')); // the hero stays dark
}

export type Scanned = { hex: string; role: string; count?: number };
export type Family = { hex: string; name: string; shades: Scanned[] };
export type Change = { from: string; to: string };
const hueGap=(a:number,b:number)=>{const d=Math.abs(a-b)%360;return Math.min(d,360-d)};
/** Lightness, chroma and hue in OKLCH. Below .025 chroma a colour reads as a grey, so its hue is ignored when grouping. */
function lch(hex:string){const {L,a,b}=hexToOklab(hex),c=Math.hypot(a,b);return {l:L,c,h:(Math.atan2(b,a)*180/Math.PI+360)%360,neutral:c<.025}}
/** The family a colour belongs to: greys split into light and dark, everything else goes to the nearest hue within 25 degrees. */
export function familyOf(hex:string,families:readonly string[]):string|undefined {
  const own=lch(hex);let best:string|undefined,gap=25;
  for(const family of families){
    const f=lch(family);if(f.neutral!==own.neutral)continue;
    if(own.neutral){if((f.l>=.6)===(own.l>=.6))return family}
    else if(hueGap(f.h,own.h)<gap){best=family;gap=hueGap(f.h,own.h)}
  }
  return best;
}
/** Groups shades of one colour. The first colour of a hue, normally the most prominent, stands for it. */
export function groupShades(colors:readonly Scanned[]):Family[] {
  const bases:string[]=[];for(const c of colors)if(!familyOf(c.hex,bases))bases.push(c.hex);
  const used:Record<string,number>={};
  return bases.map(hex=>{
    const {l,h,neutral}=lch(hex);
    const word=neutral?(l>=.6?'Light neutrals':'Dark neutrals'):[[12,'Pink'],[45,'Red'],[75,'Orange'],[115,'Yellow'],[175,'Green'],[215,'Teal'],[280,'Blue'],[325,'Purple'],[361,'Pink']].find(([end])=>h<(end as number))![1] as string;
    used[word]=(used[word]??0)+1;
    const shades=colors.filter(c=>familyOf(c.hex,bases)===hex).sort((x,y)=>hexToOklab(y.hex).L-hexToOklab(x.hex).L);
    // Greys are anchored on their extreme, the page or text colour, rather than on a common mid grey.
    return {hex:neutral?shades[l>=.6?0:shades.length-1].hex:hex,name:used[word]>1?`${word} ${used[word]}`:word,shades};
  });
}
/** Moves one shade along with its family: same hue and strength as the new colour, and the same place between black and white. */
export function shiftShade(shade:string,from:string,to:string){
  if(shade===from)return to;
  const s=lch(shade),f=lch(from),t=lch(to);
  const l=s.l>=f.l?t.l+(1-t.l)*(f.l<1?(s.l-f.l)/(1-f.l):0):t.l*s.l/f.l;
  const c=t.c*(f.neutral?1:Math.min(1.5,s.c/f.c)),a=c*Math.cos(t.h*Math.PI/180),b=c*Math.sin(t.h*Math.PI/180);
  const x=(l+.3963377774*a+.2158037573*b)**3,y=(l-.1055613458*a-.0638541728*b)**3,z=(l-.0894841775*a-1.291485548*b)**3;
  const channel=(v:number)=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
  return rgbToHex(channel(4.0767416621*x-3.3077115913*y+.2309699292*z),channel(-1.2684380046*x+2.6097574011*y-.3413193965*z),channel(-.0041960863*x-.7034186147*y+1.707614701*z));
}
/** The new colour for `hex`, or undefined when its family was not changed. */
export function recolour(hex:string,families:readonly string[],changes:readonly Change[]):string|undefined {
  const family=familyOf(hex,families),change=family&&changes.find(c=>familyOf(c.from,families)===family);
  return change?shiftShade(hex,change.from,change.to):undefined;
}
/** The family a pixel of the recoloured page belongs to. */
export function familyAt(hex:string,families:readonly Family[],changes:readonly Change[]):Family|undefined {
  const bases=families.map(f=>f.hex),painted=bases.map(b=>recolour(b,bases,changes)??b),hit=familyOf(hex,painted);
  return hit?families[painted.indexOf(hit)]:undefined;
}
/** The site's own variables with their new values, then named tokens for changed families that no variable covers. */
export function overrideCss(variables:readonly(readonly [name:string,from:string,to:string])[],families:readonly Family[],changes:readonly Change[]){
  const bases=families.map(f=>f.hex),covered=new Set(variables.map(v=>familyOf(v[1].slice(0,7),bases)));
  const tokens=families.filter(f=>!covered.has(f.hex)).flatMap(f=>f.shades.flatMap((s,i)=>{const to=recolour(s.hex,bases,changes);return to?[`  --${f.name.toLowerCase().replace(/ /g,'-')}-${i+1}: ${to}; /* was ${s.hex} */`]:[]}));
  const own=variables.map(([name,from,to])=>`  ${name}: ${to}; /* was ${from} */`);
  if(own.length&&tokens.length)tokens.unshift('  /* Written directly in the site\'s CSS, so these names are new */');
  return own.length||tokens.length?`:root {\n${[...own,...tokens].join('\n')}\n}\n`:'';
}

export type Recipe={base:string;harmony:Harmony;size:number;locks:Record<number,string>};
const SIZES=[3,4,5,6,8];
/** The palette as a query string, for links. */
export function encodeRecipe({base,harmony,size,locks}:Recipe){
  const q=new URLSearchParams({base:base.slice(1),rule:harmony,size:String(size)}),kept=Object.entries(locks);
  if(kept.length)q.set('lock',kept.map(([i,hex])=>`${i}-${hex.slice(1)}`).join('.'));
  return q.toString();
}
/** Reads a link. It can come from anyone, so anything invalid falls back; without a valid base there is no palette. */
export function decodeRecipe(query:string):Recipe|null {
  const q=new URLSearchParams(query),base=normalizeHex(q.get('base')??'');if(!base)return null;
  const size=Number(q.get('size')),locks:Record<number,string>={};
  for(const part of (q.get('lock')??'').split('.')){const m=/^([0-7])-([\da-f]{6})$/i.exec(part);if(m)locks[Number(m[1])]=`#${m[2].toUpperCase()}`}
  return {base,harmony:HARMONIES.find(h=>h.id===q.get('rule'))?.id??'chromatic38',size:SIZES.includes(size)?size:5,locks};
}

export type ExportFormat='css'|'themes'|'tailwind'|'shadcn'|'figma'|'json';
export const EXPORTS:readonly{value:ExportFormat;label:string;file:string}[]=[
  {value:'css',label:'CSS variables',file:'palette.css'},{value:'themes',label:'CSS, light and dark',file:'themes.css'},{value:'tailwind',label:'Tailwind v4',file:'tailwind-theme.css'},
  {value:'shadcn',label:'shadcn/ui',file:'shadcn-theme.css'},{value:'figma',label:'Design tokens (Figma)',file:'tokens.json'},{value:'json',label:'JSON',file:'palette.json'},
];
export function exportPalette(format:ExportFormat,colors:readonly Swatch[],recipe:Recipe):string {
  const seen:Record<string,number>={},named=colors.map(c=>{const key=c.role.toLowerCase().replace(/[^a-z0-9]+/g,'-');seen[key]=(seen[key]??0)+1;return [seen[key]>1?`${key}-${seen[key]}`:key,c.hex] as const});
  const block=(selector:string,rows:readonly(readonly [string,string])[])=>`${selector} {\n${rows.map(([k,v])=>`  --${k}: ${v};`).join('\n')}\n}\n`;
  const [light,dark]=(['light','dark'] as const).map(mode=>interfaceTone(colors,mode));
  switch(format){
    case 'css':return block(':root',named.map(([k,v])=>[`color-${k}`,v]));
    case 'tailwind':return `@import "tailwindcss";\n\n${block('@theme',named.map(([k,v])=>[`color-${k}`,v]))}`;
    case 'themes':{
      const rows=(t:Tone)=>[['background',t.bg],['text',t.fg],['surface',t.surface],['surface-strong',t.surfaceStrong],['primary',t.primary],['primary-hover',t.primaryHover],['on-primary',t.onPrimary]] as const;
      return `${block(':root',[...named.map(([k,v])=>[`color-${k}`,v] as const),...rows(light)])}\n${block('[data-theme="dark"]',rows(dark))}`;
    }
    case 'shadcn':{
      const accent=colors[1]?.hex??colors[0].hex,rows=(t:Tone)=>[['background',t.bg],['foreground',t.fg],['card',t.surface],['card-foreground',t.fg],['popover',t.surface],['popover-foreground',t.fg],['primary',t.primary],['primary-foreground',t.onPrimary],['secondary',t.surfaceStrong],['secondary-foreground',t.fg],['muted',t.surfaceStrong],['muted-foreground',t.fg],['accent',accent],['accent-foreground',inkOn(accent)],['border',t.surfaceStrong],['input',t.surfaceStrong],['ring',t.primary]] as const;
      return `${block(':root',rows(light))}\n${block('.dark',rows(dark))}`;
    }
    case 'figma':return JSON.stringify({color:Object.fromEntries(named.map(([k,v])=>[k,{$type:'color',$value:v}]))},null,2);
    case 'json':return JSON.stringify({...recipe,colors},null,2);
  }
}

/** Text on a background, as found on a scanned page. */
export type Pair={text:string;background:string;large:boolean;count:number;sample:string};
export type Issue=Pair&{ratio:number;need:number;fix?:Change};
/** Text a recolour made too hard to read, most common first, each with the nearest change that fixes it. Text that was already failing and got no worse is left out. */
export function contrastIssues(pairs:readonly Pair[],families:readonly Family[],changes:readonly Change[]):Issue[] {
  if(!changes.length)return [];
  const bases=families.map(f=>f.hex),chosen=new Map(changes.flatMap(c=>{const f=familyOf(c.from,bases);return f?[[f,c] as const]:[]}));
  const known=pairs.map(p=>({p,need:p.large?3:4.5,was:contrastRatio(p.text,p.background),tf:familyOf(p.text,bases),bf:familyOf(p.background,bases)}));
  type Known=typeof known[number];
  const paint=(hex:string,family:string|undefined,map:Map<string,Change>)=>{const c=family&&map.get(family);return c?shiftShade(hex,c.from,c.to):hex};
  const ratio=(k:Known,map:Map<string,Change>)=>contrastRatio(paint(k.p.text,k.tf,map),paint(k.p.background,k.bf,map));
  const failing=(k:Known,map:Map<string,Change>)=>{const r=ratio(k,map);return r<k.need&&r<k.was-.05};
  const bad=known.filter(k=>failing(k,chosen)).sort((a,b)=>b.p.count-a.p.count).slice(0,5);
  return bad.map(k=>{
    let fix:Change|undefined,best=Infinity;
    for(const family of new Set([k.tf,k.bf])){
      const change=family&&chosen.get(family);if(!family||!change)continue;
      const {h,s,l}=hexToHsl(change.to);
      for(const way of [-1,1])for(let step=1;step<=34;step++){
        const next=l+way*step*.03;if(next<0||next>1)break;
        const to=hslToHex(h,s,next),map=new Map(chosen).set(family,{from:change.from,to});
        if(ratio(k,map)<k.need)continue;
        // One change that fixes everything beats a smaller one that leaves or breaks something else.
        const cost=known.filter(o=>failing(o,map)).length*100+step;
        if(cost<best){best=cost;fix={from:change.from,to}}
      }
    }
    return {...k.p,ratio:ratio(k,chosen),need:k.need,fix};
  });
}

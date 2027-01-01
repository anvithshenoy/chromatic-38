export type HSV = { h: number; s: number; v: number };
export type Harmony = 'chromatic38' | 'monochromatic' | 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic';
export type Swatch = { role: string; hex: string; locked?: boolean };

export const HARMONIES: { id: Harmony; name: string; description: string }[] = [
  { id: 'chromatic38', name: 'Chromatic 38', description: 'The accent sits 38% of the way round the colour wheel. The light colour keeps 38% of the saturation, and the dark one keeps 38% of the lightness.' },
  { id: 'monochromatic', name: 'Monochromatic', description: 'One hue, from pale to very dark.' },
  { id: 'complementary', name: 'Complementary', description: 'Two hues from opposite sides of the wheel. They clash a little, which is the point.' },
  { id: 'analogous', name: 'Analogous', description: 'Hues that sit next to each other on the wheel. Hard to get wrong.' },
  { id: 'triadic', name: 'Triadic', description: 'Three hues, evenly spaced. Let one lead or they fight.' },
  { id: 'split', name: 'Split complementary', description: 'Your base, plus the two hues either side of its opposite. Calmer than complementary.' },
  { id: 'tetradic', name: 'Tetradic', description: 'Two pairs of opposites. A lot of colour, so pick one to use most.' },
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
/** A base this close to black, white or grey has no hue to build a harmony from. */
export const isNeutral=(hex:string)=>{const {h,s,l}=hexToHsl(hex);return oklabDistance(hslToHex(h,s,l),hslToHex(h+180,s,l))<.04};
/** The base is always the first swatch, unchanged. */
export function generatePalette(baseInput:string, harmony:Harmony, size=5): Swatch[] {
  const base=normalizeHex(baseInput)||'#2477F2',{h,s,l}=hexToHsl(base),neutral=isNeutral(base);
  let turns:number[],roles:string[];
  switch(harmony){
    case 'chromatic38':{
      const light=hslToHex(h,s*.38,Math.min(.94,l+.30)),dark=hslToHex(h,s,Math.max(.06,l*.38));
      // Turning the hue of a grey does nothing, so its accent moves 38% in lightness instead, and steps that would land on the base go the other way.
      if(neutral)return [{role:'Main',hex:base},{role:'Accent',hex:hslToHex(h,s,l<.5?l+.38:l-.38)},{role:'Light',hex:l>.85?hslToHex(h,s*.38,l-.15):light},{role:'Dark',hex:l<.15?hslToHex(h,s,l+.15):dark}];
      return [{role:'Main',hex:base},{role:'Accent',hex:hslToHex(rotate(h,-136.8),s,l)},{role:'Light',hex:light},{role:'Dark',hex:dark}];
    }
    case 'monochromatic': turns=[0]; roles=['Base']; break;
    case 'complementary': turns=[0,180]; roles=['Base','Complement']; break;
    case 'analogous': turns=[0,30,-30,60,-60]; roles=['Base','Analogous +1','Analogous −1','Analogous +2','Analogous −2']; break;
    case 'triadic': turns=[0,120,240]; roles=['Base','Triad 2','Triad 3']; break;
    case 'split': turns=[0,150,210]; roles=['Base','Split 1','Split 2']; break;
    case 'tetradic': turns=[0,90,180,270]; roles=['Base','Tetrad 2','Complement','Tetrad 4']; break;
  }
  if(neutral){turns=[0];roles=['Base']}
  const n=turns.length,rounds=Math.ceil(size/n),step=.76/(n===1?rounds:Math.max(4,rounds)),names=new Map<string,number>();
  return Array.from({length:size},(_,i)=>{
    const hue=rotate(h,turns[i%n]),role=roles[i%n],round=Math.floor(i/n);
    if(!round)return {role,hex:i?hslToHex(hue,s,l):base};
    // Out of hues: go round again at other lightnesses, evenly spread so that none repeat.
    const light=.12+((l-.12+round*step)%.76+.76)%.76,kind=light>l?'tint':'shade',name=n===1?kind[0].toUpperCase()+kind.slice(1):`${role} ${kind}`,times=(names.get(name)??0)+1;names.set(name,times);
    return {role:times>1?`${name} ${times}`:name,hex:hslToHex(hue,s,light)};
  });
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
export type Slot='background'|'text'|'primary'|'accent';
/** The colours a person placed by hand, as positions in the palette, so they follow it when it changes. */
export type Placed=Partial<Record<Slot,number>>;
/** The sample site's theme, with hand-placed colours over the automatic ones. */
export function paintSite(colors:Swatch[],placed:Placed){
  const theme=siteTheme(colors),picked=(slot:Slot)=>{const i=placed[slot];return i===undefined?undefined:colors[i]?.hex};
  const background=picked('background')??theme.background,readable=contrastRatio(theme.text,background)>=4.5;
  return {background,text:picked('text')??(readable?theme.text:inkOn(background)),primary:picked('primary')??theme.primary,accent:picked('accent')??theme.accent};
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
  return oklabToHex(l,a,b);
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

/** `placed` is how the sample site was painted. */
export type Recipe={base:string;harmony:Harmony;size:number;locks:Record<number,string>;placed?:Placed};
const SIZES=[3,4,5,6,8],SLOT_KEYS:Record<string,Slot>={b:'background',t:'text',p:'primary',a:'accent'};
/** The palette as a query string, for links. */
export function encodeRecipe({base,harmony,size,locks,placed={}}:Recipe){
  const q=new URLSearchParams({v:'2',base:base.slice(1),rule:harmony,size:String(size)}),kept=Object.entries(locks);
  if(kept.length)q.set('lock',kept.map(([i,hex])=>`${i}-${hex.slice(1)}`).join('.'));
  const site=Object.entries(SLOT_KEYS).flatMap(([key,slot])=>placed[slot]===undefined?[]:[key+placed[slot]]);
  if(site.length)q.set('site',site.join('.'));
  return q.toString();
}
/** Reads a link. It can come from anyone, so anything invalid falls back; without a valid base there is no palette. */
export function decodeRecipe(query:string):Recipe|null {
  const q=new URLSearchParams(query),base=normalizeHex(q.get('base')??'');if(!base)return null;
  const size=Number(q.get('size')),locks:Record<number,string>={},placed:Placed={};
  for(const part of (q.get('lock')??'').split('.')){const m=/^([0-7])-([\da-f]{6})$/i.exec(part);if(m)locks[Number(m[1])]=`#${m[2].toUpperCase()}`}
  for(const part of (q.get('site')??'').split('.')){const m=/^([btpa])([0-7])$/.exec(part);if(m)placed[SLOT_KEYS[m[1]]]=Number(m[2])}
  const recipe:Recipe={base,harmony:HARMONIES.find(h=>h.id===q.get('rule'))?.id??'chromatic38',size:SIZES.includes(size)?size:5,locks},site=Object.keys(placed).length?{placed}:{};
  const old=q.get('v')?null:firstVersion(recipe);
  return {...(old?recipeFor(old.map((hex,i)=>locks[i]??hex),recipe.harmony):recipe),...site};
}
/** Links without a version come from when two rules did not start with the base. They keep the colours they were shared with. */
function firstVersion({base,harmony,size}:Recipe){
  const {h,s,l}=hexToHsl(base);
  if(harmony==='analogous')return [-60,-30,0,30,60].slice(0,size).map(turn=>hslToHex(h+turn,s,l));
  if(harmony==='monochromatic')return Array.from({length:size},(_,i)=>hslToHex(h,Math.max(.12,s*(.45+i*.11)),.94-i*(.82/(size-1))));
  return null;
}
/** The rule whose hues sit nearest to these colours. */
export function closestHarmony(colors:readonly string[]):Harmony {
  const hues=colors.filter(c=>!isNeutral(c)).map(c=>hexToHsl(c).h);if(hues.length<2)return 'monochromatic';
  const rules:[Harmony,number[]][]=[['monochromatic',[0]],['analogous',[0,30,-30,60,-60]],['complementary',[0,180]],['split',[0,150,210]],['triadic',[0,120,240]],['tetradic',[0,90,180,270]]];
  // A rule with more hues fits anything better, so each one costs a little.
  const cost=(turns:number[])=>hues.reduce((sum,h)=>sum+Math.min(...turns.map(t=>hueGap(rotate(hues[0],t),h))),0)/hues.length+turns.length*2.5;
  return rules.sort((x,y)=>cost(x[1])-cost(y[1]))[0][0];
}
/** A recipe that gives exactly these colours: whatever the rule would not produce is locked. */
export function recipeFor(colors:readonly string[],harmony?:Harmony):Recipe {
  const size=[...SIZES].reverse().find(n=>n<=colors.length)??3,rule=harmony&&(harmony!=='chromatic38'||colors.length===4)?harmony:closestHarmony(colors),locks:Record<number,string>={};
  const made=generatePalette(colors[0],rule,size);colors.slice(0,size).forEach((hex,i)=>{if(made[i]?.hex!==hex)locks[i]=hex});
  return {base:colors[0],harmony:rule,size,locks};
}

/** Colours two palettes have in common, as pairs of positions. Near enough counts: most people could not tell them apart. */
export function sharedColours(a:readonly string[],b:readonly string[]){
  const pairs=a.flatMap((x,i)=>b.map((y,j)=>({i,j,gap:oklabDistance(x,y)}))).filter(p=>p.gap<.05).sort((p,q)=>p.gap-q.gap),out:[number,number][]=[];
  for(const {i,j} of pairs)if(!out.some(([x,y])=>x===i||y===j))out.push([i,j]);
  return out;
}
/** One palette from two: starts with the first one's base, then keeps adding whichever colour is least like those already in. */
export function mergePalettes(a:readonly string[],b:readonly string[],size=5){
  const shared=sharedColours(a,b),rest=[...a.slice(1),...b.filter((_,j)=>!shared.some(([,y])=>y===j))],out=[a[0]];
  while(out.length<size&&rest.length){
    const gap=(hex:string)=>Math.min(...out.map(o=>oklabDistance(o,hex))),next=rest.reduce((x,y)=>gap(y)>gap(x)?y:x);
    rest.splice(rest.indexOf(next),1);if(gap(next)>.02)out.push(next);
  }
  return out;
}

const WORDS:[number,string,string[]][]=[[12,'pink',['Peony','Lipstick']],[35,'red',['Ember','Brick']],[75,'orange',['Clay','Marigold']],[115,'yellow',['Brass','Citrus']],[175,'green',['Moss','Bottle']],[215,'teal',['Lagoon','Verdigris']],[280,'blue',['Harbour','Ink']],[325,'purple',['Plum','Iris']],[361,'pink',['Peony','Lipstick']]];
/** A plain name, such as "deep blue". */
export function nameColour(hex:string){
  const {l,c,h,neutral}=lch(hex);
  if(neutral)return l>.97?'white':l<.18?'black':l>.8?'pale grey':l<.4?'charcoal':'grey';
  const word=WORDS.find(([end])=>h<end)![1];
  return `${l>.85?'pale ':l<.42?'deep ':c<.08?'dusty ':c>.19?'vivid ':''}${word}`;
}
export type Character={name:string;word:string;warm:number;vivid:number;range:number;about:string;suits:string};
/** What a palette feels like, worked out from its measurements alone: the same colours always read the same. */
export function describePalette(colors:readonly string[]):Character {
  const all=colors.map(lch),total=all.reduce((n,c)=>n+c.c,0)||1,warmth=all.reduce((n,c)=>n+(c.h<115||c.h>=325?c.c:0),0)/total;
  const c=total===1&&all.every(x=>!x.c)?0:total/all.length,l=all.reduce((n,x)=>n+x.l,0)/all.length,range=Math.max(...all.map(x=>x.l))-Math.min(...all.map(x=>x.l));
  const strong=all.filter(x=>!x.neutral),spread=Math.max(0,...strong.flatMap(x=>strong.map(y=>hueGap(x.h,y.h)))),warm=warmth>.6,cool=warmth<.4;
  const earthy=strong.length>0&&strong.every(x=>x.h>35&&x.h<165);
  const [word,about,suits]=c<.03?['Minimal','Almost no colour, so light and dark do the work.','galleries and documentation']
    :l<.45&&c<.1?['Industrial','Dark and restrained, like painted steel.','dashboards and hardware']
    :earthy&&c<.15?['Organic','Earth and leaf hues at a natural strength.','food, or anything made by hand']
    :c<.1&&range>.45?['Editorial','Muted colours with a wide step from light to dark.','magazines, portfolios and long reads']
    :warm&&c<.14?['Nostalgic','Warm and a little faded, like an old print.','cafés and record sleeves']
    :cool&&c>.14&&spread<110?['Futuristic','Cool, saturated and close together.','software and music']
    :range>.5?['Cinematic','Strong colour held between deep shadow and bright light.','film posters and landing pages']
    :spread>110&&l>.6?['Playful','Bright hues from opposite sides of the wheel.','games, festivals and things for children']
    :c>.17?['Brutalist','Full-strength colour with little to soften it.','streetwear and loud headlines']
    :['Balanced','Nothing here shouts.','brands that turn up in lots of places'];
  const lead=all[0].neutral?all.reduce((a,b)=>b.c>a.c?b:a):all[0],warmLead=lead.h<115||lead.h>=325,pair=WORDS.find(([end])=>lead.h<end)![2];
  const noun=lead.neutral?(l>.6?'Chalk':'Graphite'):pair[colors.reduce((n,x)=>n+parseInt(x.slice(1),16),0)%pair.length];
  const first=c<.03?'Quiet':l>.8?'Pale':l<.45?'Midnight':c>.17?'Electric':c<.09?'Dusty':warmLead?'Warm':'Cool';
  return {name:`${first} ${noun}`,word,warm:c<.01?.5:warmth,vivid:Math.min(1,c/.25),range,about,suits};
}

const linear=(hex:string)=>Object.values(hexToRgb(hex)).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
const encoded=(rgb:number[])=>{const [r,g,b]=rgb.map(v=>{const x=Math.min(1,Math.max(0,v));return 255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)});return rgbToHex(r,g,b)};
function oklabToHex(L:number,a:number,b:number){
  const x=(L+.3963377774*a+.2158037573*b)**3,y=(L-.1055613458*a-.0638541728*b)**3,z=(L-.0894841775*a-1.291485548*b)**3;
  return encoded([4.0767416621*x-3.3077115913*y+.2309699292*z,-1.2684380046*x+2.6097574011*y-.3413193965*z,-.0041960863*x-.7034186147*y+1.707614701*z]);
}
/** Mixes as the eye does, so the middle does not go grey. */
export function mix(x:string,y:string,t:number){const p=hexToOklab(x),q=hexToOklab(y);return oklabToHex(p.L+(q.L-p.L)*t,p.a+(q.a-p.a)*t,p.b+(q.b-p.b)*t)}
/** Nine steps from light to dark at the colour's own hue. */
export const scale=(hex:string)=>[.9,.72,.5,.25,0,.2,.4,.6,.78].map((t,i)=>mix(hex,i<4?'#FFFFFF':'#000000',t));
/** One colour in the notations people paste. */
export function notations(hex:string){
  const {r,g,b}=hexToRgb(hex),{h,s,l}=hexToHsl(hex),hsv=hexToHsv(hex),o=lch(hex),n=(v:number)=>Math.round(v);
  return [['HEX',hex],['RGB',`rgb(${r} ${g} ${b})`],['HSL',`hsl(${n(h)} ${n(s*100)}% ${n(l*100)}%)`],['HSV',`${n(hsv.h)}° ${n(hsv.s*100)}% ${n(hsv.v*100)}%`],['OKLCH',`oklch(${(o.l*100).toFixed(1)}% ${o.c.toFixed(3)} ${o.c<.002?0:n(o.h)})`]] as const;
}

export type Vision='normal'|'protanopia'|'deuteranopia'|'tritanopia'|'grey';
// Machado, Oliveira and Fernandes (2009), full severity, on linear RGB.
const MATRICES:Record<'protanopia'|'deuteranopia'|'tritanopia',number[][]>={
  protanopia:[[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]],
  deuteranopia:[[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.01182,.04294,.968881]],
  tritanopia:[[1.255528,-.076749,-.178779],[-.078411,.930809,.147602],[.004733,.691367,.3039]],
};
/** Roughly how a colour looks with a colour vision deficiency, or printed in grey. */
export function simulate(hex:string,vision:Vision){
  if(vision==='normal')return hex;
  const rgb=linear(hex);
  return encoded(vision==='grey'?Array(3).fill(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]):MATRICES[vision].map(row=>row.reduce((n,k,i)=>n+k*rgb[i],0)));
}
/** Pairs, by position, that are easy to tell apart normally but not with this vision. */
export function lookalikes(colors:readonly string[],vision:Vision){
  const seen=colors.map(c=>simulate(c,vision)),out:[number,number][]=[];
  for(let i=0;i<colors.length;i++)for(let j=i+1;j<colors.length;j++)if(oklabDistance(seen[i],seen[j])<.07&&oklabDistance(colors[i],colors[j])>=.1)out.push([i,j]);
  return out;
}
/** The nearest lightness of `hex` that reaches `need` on `on`. Black or white when its own hue cannot. */
export function readable(hex:string,on:string,need=4.5){
  if(contrastRatio(hex,on)>=need)return hex;
  const {h,s,l}=hexToHsl(hex);
  for(let step=.01;step<=1;step+=.01)for(const next of [l-step,l+step])if(next>=0&&next<=1){const c=hslToHex(h,s,next);if(contrastRatio(c,on)>=need)return c}
  return inkOn(on);
}
/** Every colour an interface needs, worked out from the four that were chosen. Text colours reach 4.5:1 where they are used. */
export function siteTokens({background,text,primary,accent}:Record<Slot,string>){
  const surface=mix(background,text,.05),on=(hex:string)=>readable(hex,surface,4.6);
  const signal=(hue:number)=>{const c=hslToHex(hue,.7,.4);return contrastRatio(c,background)>=4.5&&contrastRatio(c,surface)>=4.5?c:on(c)};
  return {background,surface,text,muted:on(mix(text,background,.35)),border:mix(background,text,.18),primary,'on-primary':inkOn(primary),secondary:mix(background,primary,.16),'on-secondary':readable(text,mix(background,primary,.16)),accent,'on-accent':inkOn(accent),success:signal(145),warning:signal(35),error:signal(4)};
}

export type Stop={hex:string;at:number};
export type Gradient={type:'linear'|'radial'|'conic';angle:number;stops:readonly Stop[]};
/** The gradient in CSS. Stops in between are written out, mixed in OKLab, so it looks the same in browsers without `in oklab`. */
export function gradientCss({type,angle,stops}:Gradient,smooth=true){
  const list=[...stops].sort((a,b)=>a.at-b.at),full=list.flatMap((s,i)=>{
    const next=list[i+1];if(!smooth||!next||next.at-s.at<2||s.hex===next.hex)return [s];
    return [s,...[.25,.5,.75].map(t=>({hex:mix(s.hex,next.hex,t),at:s.at+(next.at-s.at)*t}))];
  }).map(s=>`${s.hex} ${+s.at.toFixed(1)}%`).join(', ');
  return type==='linear'?`linear-gradient(${Math.round(angle)}deg, ${full})`:type==='radial'?`radial-gradient(circle, ${full})`:`conic-gradient(from ${Math.round(angle)}deg, ${full})`;
}

export type Pick={hex:string;share:number;x:number;y:number};
/** The main colours of an image (RGBA bytes), each with a place where it can be seen. No randomness: an image always gives the same colours. */
export function extractColours(data:ArrayLike<number>,width:number,count:number):Pick[] {
  const bins=new Map<number,{n:number;r:number;g:number;b:number;at:number}>();let total=0;
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<128)continue;
    const key=(data[i]>>4)<<8|(data[i+1]>>4)<<4|data[i+2]>>4,bin=bins.get(key);total++;
    if(bin){bin.n++;bin.r+=data[i];bin.g+=data[i+1];bin.b+=data[i+2]}else bins.set(key,{n:1,r:data[i],g:data[i+1],b:data[i+2],at:i/4});
  }
  const dots=[...bins.values()].map(b=>{const hex=rgbToHex(b.r/b.n,b.g/b.n,b.b/b.n);return {hex,n:b.n,at:b.at,...hexToOklab(hex)}}).sort((a,b)=>b.n-a.n);
  if(!dots.length)return [];
  const gap=(p:{L:number;a:number;b:number},q:{L:number;a:number;b:number})=>Math.hypot(p.L-q.L,(p.a-q.a)*1.6,(p.b-q.b)*1.6); // hue counts for more than shading
  let centres:{L:number;a:number;b:number}[]=[dots[0]];
  while(centres.length<Math.min(count,dots.length))centres.push(dots.reduce((best,d)=>{const score=Math.min(...centres.map(c=>gap(c,d)))*Math.sqrt(Math.min(d.n,total*.05));return score>best.score?{d,score}:best},{d:dots[0],score:-1}).d);
  const nearest=(d:typeof dots[number])=>centres.reduce((b,c,i)=>gap(c,d)<gap(centres[b],d)?i:b,0);
  for(let round=0;round<8;round++){
    const sums=centres.map(()=>({n:0,L:0,a:0,b:0}));
    for(const d of dots){const s=sums[nearest(d)];s.n+=d.n;s.L+=d.L*d.n;s.a+=d.a*d.n;s.b+=d.b*d.n}
    centres=sums.map((s,i)=>s.n?{L:s.L/s.n,a:s.a/s.n,b:s.b/s.n}:centres[i]);
  }
  const shares=centres.map(()=>0);for(const d of dots)shares[nearest(d)]+=d.n;
  return centres.map((c,i)=>{const d=dots.reduce((b,x)=>gap(c,x)<gap(c,b)?x:b);return {hex:d.hex,share:shares[i]/total,x:d.at%width,y:Math.floor(d.at/width)}})
    .filter((p,i,all)=>all.findIndex(q=>q.hex===p.hex)===i).sort((x,y)=>y.share*(.03+lch(y.hex).c)-x.share*(.03+lch(x.hex).c)); // the colour that carries the picture first
}

export type ExportFormat='css'|'themes'|'scss'|'tailwind'|'shadcn'|'figma'|'swift'|'android'|'json';
export const EXPORTS:readonly{value:ExportFormat;about:string;label:string;file:string}[]=[
  {value:'css',about:'Plain CSS variables. Works on any website.',label:'CSS variables',file:'palette.css'},{value:'themes',about:'CSS variables for a light and a dark version of your site.',label:'CSS, light and dark',file:'themes.css'},{value:'scss',about:'Sass variables and a map you can loop over.',label:'SCSS variables',file:'_palette.scss'},{value:'tailwind',about:'A theme block for Tailwind version 4.',label:'Tailwind v4',file:'tailwind-theme.css'},
  {value:'shadcn',about:'The colour variables shadcn/ui expects, light and dark.',label:'shadcn/ui',file:'shadcn-theme.css'},{value:'figma',about:'A tokens file for Figma variable and token plugins.',label:'Design tokens (Figma)',file:'tokens.json'},{value:'swift',about:'A Color extension for SwiftUI apps.',label:'SwiftUI',file:'Palette.swift'},{value:'android',about:'A colors.xml file for Android apps.',label:'Android XML',file:'colors.xml'},{value:'json',about:'Plain data, for scripts and other tools.',label:'JSON',file:'palette.json'},
];
export function exportPalette(format:ExportFormat,colors:readonly Swatch[],recipe:Recipe):string {
  const seen:Record<string,number>={},named=colors.map(c=>{const key=c.role.toLowerCase().replace('+','plus ').replace('−','minus ').replace(/[^a-z0-9]+/g,'-');seen[key]=(seen[key]??0)+1;return [seen[key]>1?`${key}-${seen[key]}`:key,c.hex] as const});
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
    case 'scss':return `${named.map(([k,v])=>`$${k}: ${v};`).join('\n')}\n\n$palette: (\n${named.map(([k])=>`  "${k}": $${k},`).join('\n')}\n);\n`;
    case 'swift':return `import SwiftUI\n\nextension Color {\n${named.map(([k,v])=>{const {r,g,b}=hexToRgb(v),part=(n:number)=>(n/255).toFixed(4);return `    static let palette${k.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join('')} = Color(red: ${part(r)}, green: ${part(g)}, blue: ${part(b)}) // ${v}`}).join('\n')}\n}\n`;
    case 'android':return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${named.map(([k,v])=>`    <color name="palette_${k.replace(/-/g,'_')}">${v}</color>`).join('\n')}\n</resources>\n`;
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

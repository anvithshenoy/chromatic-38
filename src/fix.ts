import { exempt, needFor, NON_TEXT, runAudit, type Finding, type Theme } from './audit.ts';
import { contrastRatio, readable } from './colorEngine.ts';

/** CSS for one finding. `left` names the places a rule could not change safely. */
export type Fix={css:string;left:string[]};
/** What each kind of fix writes. The preview service builds its CSS from these too, so that it never has to accept any. */
export const KINDS={
  'text-contrast':{after:'',rule:(c:string)=>`color: ${c};`},
  'placeholder-contrast':{after:'::placeholder',rule:(c:string)=>`color: ${c};\n  opacity: 1;`},
  'field-edges':{after:'',rule:(c:string)=>`border: 1px solid ${c};`},
  'focus-contrast':{after:':focus-visible',rule:(c:string)=>`outline: 2px solid ${c};\n  outline-offset: 2px;`},
} as const;
export type Kind=keyof typeof KINDS;
/** One place, and the colour it should get. */
export type Step={kind:Kind;at:string;hex:string};
/** A step, the colour it replaces and what the new one has to stand out from. */
export type Plan=Step&{from:string;grounds:Use['grounds']};
/** A colour in use: every place that has it, and what it must stand out from. */
export type Use={places:readonly string[];colour:string;grounds:readonly [against:string,need:number][];fixed?:boolean};

type Part={tag:string;id:string;classes:string[]};
/** One `tag#id` or `tag.one.two`. A class may hold a dot itself (`p-1.5`), so digits either side of one are joined again. */
function part(word:string):Part|null{
  const tag=word.match(/^[a-z][a-z\d-]*/)?.[0],rest=word.slice(tag?.length??0);
  if(!tag||/[\s\p{Cc}]/u.test(word)||(rest&&!/^[#.]./.test(rest)))return null;
  if(rest[0]==='#')return {tag,id:rest.slice(1),classes:[]};
  const classes:string[]=[];for(const c of rest.split('.').slice(1)){const last=classes.length-1;if(last>=0&&/^\d/.test(c)&&/\d$/.test(classes[last]))classes[last]+=`.${c}`;else if(c)classes.push(c)}
  return {tag,id:'',classes};
}
/** A place as the scanner writes it: the element, after its parent and ` > ` when that is known. */
function split(at:string):{own:Part;parent?:Part}|null{
  const words=at.split(' > ').map(part),own=words.pop();
  return at.length<120&&own&&words.length<2&&words.every(w=>w)?{own,parent:words[0]??undefined}:null; // 120 is where the service cuts it
}
/** These words come from a stranger's page, so everything but plain letters is escaped. */
const escape=(word:string)=>word.replace(/[^\w\-\u00a0-\uffff]/g,'\\$&').replace(/^-?\d/,d=>`${d.slice(0,-1)}\\3${d.slice(-1)} `).replace(/^-$/,'\\-');
const written=(p:Part)=>p.tag+(p.id?`#${escape(p.id)}`:p.classes.map(c=>`.${escape(c)}`).join(''));
export function selectorOf(at:string){const p=split(at);return p&&[p.parent,p.own].flatMap(x=>x?[written(x)]:[]).join(' > ')}
/** An element with an id is written without its classes, so those count as a match. */
const fits=(rule:Part,p:Part)=>rule.tag===p.tag&&(rule.id?rule.id===p.id:!!p.id||rule.classes.every(c=>p.classes.includes(c)));
/** Whether a rule for one place may also change another. Anything not known counts as yes. */
function reaches(rule:string,at:string){const a=split(rule),b=split(at);return !!a&&(!b||(fits(a.own,b.own)&&(!a.parent||!b.parent||fits(a.parent,b.parent))))}

/** The one colour that works everywhere this rule reaches, and what it was checked against, or null when it would also recolour something else. */
function colourFor(at:string,colour:string,uses:readonly Use[],extra:Use['grounds']=[]){
  const hit=uses.filter(u=>u.places.some(p=>reaches(at,p)));
  if(!hit.length||hit.some(u=>u.fixed||u.colour!==colour))return null;
  const grounds=[...hit.flatMap(u=>u.grounds),...extra],hex=grounds.map(([against,need])=>readable(colour,against,need)).find(c=>passes(c,grounds));
  return hex?{hex,grounds}:null;
}
export const passes=(hex:string,grounds:Use['grounds'])=>grounds.every(([against,need])=>contrastRatio(hex,against)>=need);

/** Steps that make the same change, as one. A colour picked by hand in the preview applies to all of a group. */
export type Group={key:string;kind:Kind;from:string;hex:string;places:string[];grounds:Use['grounds']};
export function groupSteps(steps:readonly Plan[]):Group[]{
  const all=new Map<string,Group>();
  for(const {kind,from,hex,at,grounds} of steps){const key=`${kind}|${from}|${hex}`,same=all.get(key);if(same){same.places.push(at);same.grounds=[...same.grounds,...grounds]}else all.set(key,{key,kind,from,hex,places:[at],grounds})}
  return [...all.values()];
}
/** The groups as one piece of CSS. `still` names places where the site's own rule was seen to win. */
export function writeFixes(groups:readonly Group[],theme:Pick<Theme,'tokens'>,name='',still:readonly string[]=[]){
  if(!groups.length)return '';
  const head=`/* Contrast fixes from Chromatic 38${name?`, for the ${name.toLowerCase()} theme only: keep them inside the rule that sets that theme`:''}.\n   Selectors are short, so check what else they match.\n   If a colour stays as it was, a stronger rule in the site's own CSS wins: change the colour there.${still.length?`\n   Seen when tried: ${still.map(selectorOf).join(', ')}`:''} */`;
  return `${head}\n${groups.map(g=>tokenNote(theme,g.from)+write(g.kind,g.hex,g.places.map(at=>selectorOf(at)!))).join('\n\n')}\n`;
}
const write=(kind:Kind,hex:string,selectors:readonly string[])=>`${selectors.map(s=>s+KINDS[kind].after).join(',\n')} {\n  ${KINDS[kind].rule(hex)}\n}`;
function tokenNote(theme:Pick<Theme,'tokens'>,colour:string){const token=theme.tokens.find(t=>t.hex===colour&&/^--[\w-]+$/.test(t.name))?.name;return token?`/* ${token} has the old colour, ${colour}. If these places use it, a new value there may be the cleaner fix. */\n`:''}

const placesOf=(t:{at:string;also?:string[]})=>[t.at,...(t.also??[])];
/** CSS for the findings that a colour change fixes, by finding and as one block. Nothing here was tried on the site itself. */
export function fixesFor(theme:Theme,findings:readonly Finding[],name=''){
  const texts=(placeholder:boolean):Use[]=>theme.texts.filter(t=>t.kind!=='disabled'&&(t.kind==='placeholder')===placeholder).map(t=>({places:placesOf(t),colour:t.text,grounds:[[t.background,needFor(t)]],fixed:t.faded||exempt(t)}));
  const edge=(edges:readonly string[],outside:string)=>edges.reduce((a,b)=>contrastRatio(b,outside)>contrastRatio(a,outside)?b:a,outside);
  const kinds:Record<Kind,{uses:Use[];extra?:Use['grounds']}>={
    'text-contrast':{uses:texts(false)},
    'placeholder-contrast':{uses:texts(true)},
    'field-edges':{uses:theme.fields.map(f=>({places:placesOf(f),colour:edge(f.edges,f.outside),grounds:[[f.outside,NON_TEXT]]}))},
    // The new ring sits outside the element, so it has to show on the page as well.
    'focus-contrast':{uses:theme.focus.filter(f=>f.marks.length&&!f.native).map(f=>{const [mark,against]=f.marks.reduce((a,b)=>contrastRatio(...b)>contrastRatio(...a)?b:a);return {places:[f.at],colour:mark,grounds:[[against,NON_TEXT]]}}),extra:[[theme.canvas,NON_TEXT]]},
  };
  const by=new Map<string,Fix>(),steps:Plan[]=[];
  for(const f of findings){
    const kind=f.rule as Kind,from=f.pair?.text??f.colours?.[0];if(!f.automatic||!from||!Object.keys(KINDS).includes(kind))continue;
    const left=new Set<string>(),rules=new Map<string,Set<string>>();
    for(const at of f.places??(f.at?[f.at]:[])){
      const selector=selectorOf(at),made=selector&&colourFor(at,from,kinds[kind].uses,kinds[kind].extra);
      if(!made){left.add(at);continue}
      rules.set(made.hex,(rules.get(made.hex)??new Set<string>()).add(selector));
      // One place can be behind several findings, and its rule is always the same.
      if(!steps.some(s=>s.kind===kind&&s.at===at))steps.push({kind,at,from,...made});
    }
    by.set(f.id,{css:rules.size?tokenNote(theme,from)+[...rules].map(([hex,s])=>write(kind,hex,[...s])).join('\n'):'',left:[...left]});
  }
  return {by,steps,css:writeFixes(groupSteps(steps),theme,name)};
}

/** What the second measurement says about each place that was given a new colour. */
export function outcome(steps:readonly Step[],after:Theme,missing:readonly string[]){
  const bad=new Set(runAudit(after,[after],Object.keys(KINDS)).flatMap(r=>r.findings).flatMap(f=>(f.places??(f.at?[f.at]:[])).map(at=>`${f.rule}|${at}`)));
  const here=steps.filter(s=>!missing.includes(s.at)),still=here.filter(s=>bad.has(`${s.kind}|${s.at}`)).map(s=>s.at);
  return {tried:here.length,worked:here.length-still.length,still:[...new Set(still)],missing:steps.length-here.length};
}

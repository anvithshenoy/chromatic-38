type Kind='device'|'sans'|'serif'|'mono'|'display';
export type Font={id:string;name:string;kind:Kind;file?:string;weight:number;reads:boolean};
/** `weight` is how bold it looks best as a heading. `reads` is whether it holds up in a long paragraph. */
export const FONTS=[
  {id:'system',name:'Device font',kind:'device',weight:700,reads:true},
  {id:'instrument-sans',name:'Instrument Sans',kind:'sans',file:'InstrumentSans',weight:600,reads:true},
  {id:'inter',name:'Inter',kind:'sans',file:'Inter',weight:700,reads:true},
  {id:'work-sans',name:'Work Sans',kind:'sans',file:'WorkSans',weight:600,reads:true},
  {id:'source-serif',name:'Source Serif 4',kind:'serif',file:'SourceSerif4',weight:600,reads:true},
  {id:'lora',name:'Lora',kind:'serif',file:'Lora',weight:600,reads:true},
  {id:'fraunces',name:'Fraunces',kind:'serif',file:'Fraunces',weight:600,reads:false},
  {id:'playfair',name:'Playfair Display',kind:'serif',file:'PlayfairDisplay',weight:700,reads:false},
  {id:'space-grotesk',name:'Space Grotesk',kind:'display',file:'SpaceGrotesk',weight:600,reads:false},
  {id:'bricolage',name:'Bricolage Grotesque',kind:'display',file:'BricolageGrotesque',weight:700,reads:false},
  {id:'syne',name:'Syne',kind:'display',file:'Syne',weight:700,reads:false},
  {id:'jetbrains-mono',name:'JetBrains Mono',kind:'mono',file:'JetBrainsMono',weight:700,reads:false},
  {id:'sedgwick',name:'Sedgwick Ave Display',kind:'display',file:'SedgwickAveDisplay',weight:400,reads:false},
] as const satisfies readonly Font[];
export type FontId=typeof FONTS[number]['id'];
export type Fonts={heading:FontId;body:FontId};
export const fontOf=(id:FontId):Font=>FONTS.find(f=>f.id===id)!;

export type Pair=Fonts&{name:string;about:string;suits:readonly string[]};
/** `suits` holds the palette moods from describePalette(). */
export const PAIRS:readonly Pair[]=[
  {name:'Device',heading:'system',body:'system',about:'Whatever the phone or computer already uses. Nothing to download, so it is the fastest.',suits:[]},
  {name:'Product',heading:'space-grotesk',body:'inter',about:'Slightly odd headings over very plain text. Made for apps.',suits:['Futuristic']},
  {name:'Studio',heading:'bricolage',body:'instrument-sans',about:'Chunky and friendly, with calm text underneath.',suits:['Playful','Balanced']},
  {name:'Kitchen',heading:'fraunces',body:'work-sans',about:'A soft, old-fashioned serif. It feels handmade.',suits:['Organic','Nostalgic']},
  {name:'Magazine',heading:'playfair',body:'inter',about:'Thick and thin strokes that look expensive at large sizes.',suits:['Editorial','Cinematic']},
  {name:'Gallery',heading:'syne',body:'work-sans',about:'Wide, strange headings. Keep them short.',suits:['Brutalist','Minimal']},
  {name:'Reader',heading:'inter',body:'source-serif',about:'Plain headings, bookish text. Good for long articles.',suits:['Minimal','Editorial']},
  {name:'Novel',heading:'lora',body:'lora',about:'One gentle serif for everything.',suits:['Nostalgic']},
  {name:'Terminal',heading:'jetbrains-mono',body:'inter',about:'Code-style headings, normal text.',suits:['Industrial']},
  {name:'Graffiti',heading:'sedgwick',body:'instrument-sans',about:'The lettering from this site. One loud line per page is enough.',suits:['Brutalist','Playful']},
];

/** Whether two fonts get along, and why. */
export function pairNote({heading,body}:Fonts):{good:boolean;text:string}{
  const h=fontOf(heading),b=fontOf(body);
  if(h===b)return {good:true,text:'One font for both. Size and weight tell headings from text, so it always matches.'};
  if(h.kind==='device'||b.kind==='device')return {good:true,text:'The device font changes from phone to phone, so check this pair on more than one.'};
  if(h.kind===b.kind)return {good:false,text:`Both are ${h.kind==='serif'?'serifs':'plain sans fonts'}, and close enough to look like a mistake. Use one of them twice, or pick a heading that is clearly different.`};
  return {good:true,text:{serif:'A serif over a sans. The difference is obvious, which is what you want.',sans:'Plain headings over a serif that is easy to read for pages.',mono:'Every letter in the headings is the same width, so they stand apart from the text.',display:'The headings have the character and the text stays out of the way.'}[h.kind]};
}

const FALLBACK:Record<Kind,string>={device:'',sans:'system-ui, sans-serif',display:'system-ui, sans-serif',serif:'Georgia, serif',mono:'ui-monospace, monospace'};
export const fontStack=(id:FontId)=>{const f=fontOf(id);return f.kind==='device'?'system-ui, sans-serif':`'${f.name}', ${FALLBACK[f.kind]}`};
/** The fonts that have to be downloaded, each once. */
export const webFonts=({heading,body}:Fonts)=>[...new Set([heading,body])].map(fontOf).filter(f=>f.file);
/** Loads them from Google Fonts. It has to be the first line of a stylesheet. */
export function fontImport(fonts:Fonts){
  const families=webFonts(fonts).map(f=>`family=${f.name.replace(/ /g,'+')}${f.id==='sedgwick'?'':':wght@400..700'}`);
  return families.length?`@import url("https://fonts.googleapis.com/css2?${families.join('&')}&display=swap");`:'';
}
export const fontFace=(f:Font,src:string)=>`@font-face { font-family: '${f.name}'; src: url(${src}) format('woff2'); font-weight: ${f.id==='sedgwick'?'400':'400 700'}; font-display: swap; }`;

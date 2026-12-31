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
export function paletteCss(swatches:Swatch[]){return `:root {\n${swatches.map(s=>`  --color-${s.role.toLowerCase().replace(/[^a-z0-9]+/g,'-')}: ${s.hex};`).join('\n')}\n}\n`;}

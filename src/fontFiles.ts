import { fontFace, type Font } from './pairs';

const FILES=import.meta.glob<string>('./fonts/*.woff2',{query:'?url',import:'default',eager:true}),fileOf=(f:Font)=>FILES[`./fonts/${f.file}.woff2`];
export const facesOf=(fonts:readonly Font[])=>fonts.filter(f=>f.file).map(f=>fontFace(f,fileOf(f))).join('\n');
const built=new Map<string,string>();
/** The chosen fonts as CSS with the files inside, for a page that has to work by itself. */
export const buildIn=async(fonts:Font[])=>(await Promise.all(fonts.map(async f=>{
  let css=built.get(f.id);
  if(!css){
    const response=await fetch(fileOf(f));if(!response.ok)throw new Error(`${f.name} did not load`);const file=await response.blob();
    css=fontFace(f,await new Promise<string>((done,fail)=>{const r=new FileReader();r.onload=()=>done(String(r.result).replace(/^data:[^;,]*/,'data:font/woff2'));r.onerror=()=>fail(r.error);r.readAsDataURL(file)}));built.set(f.id,css);
  }
  return css;
}))).join('\n');

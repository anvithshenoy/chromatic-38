import { useEffect, useRef, useState } from 'react';
import { ImageUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { extractColours, rgbToHex, type Pick } from './colorEngine';

type Loaded={url:string;data:Uint8ClampedArray;width:number;height:number};
const SIDE=200,MAX_BYTES=30_000_000;

/** Reads a picture in this browser; it is never sent anywhere. */
async function read(file:Blob):Promise<Loaded>{
  const bitmap=await createImageBitmap(file),k=Math.min(1,SIDE/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k));
  const c=canvas.getContext('2d',{willReadFrequently:true})!;c.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  return {url:URL.createObjectURL(file),data:c.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height};
}

/** A button that turns a photo into a palette. Each colour gets a pin on the picture, which can be dragged to pick another. */
export default function Photo({count,onColours}:{count:number;onColours:(colors:string[])=>void}){
  const [image,setImage]=useState<Loaded|null>(null),[pins,setPins]=useState<Pick[]>([]),[over,setOver]=useState(false),input=useRef<HTMLInputElement>(null),frame=useRef<HTMLDivElement>(null);
  const latest=useRef({count,onColours});latest.current={count,onColours};
  const open=async(file:Blob|null|undefined)=>{
    if(!file)return;
    if(!file.type.startsWith('image/')||file.size>MAX_BYTES){toast.error(file.type.startsWith('image/')?'That picture is over 30 MB. Try a smaller one.':'That is not a picture. Try a JPG, PNG or WebP.');return}
    try{
      const next=await read(file),found=extractColours(next.data,next.width,latest.current.count);
      if(found.length<2){URL.revokeObjectURL(next.url);toast.error('That picture is all one colour, so there is no palette in it.');return}
      setImage(next);setPins(found);latest.current.onColours(found.map(p=>p.hex));
    }catch{toast.error('That picture could not be opened. Try a JPG, PNG or WebP.')}
  };
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image.url)},[image]);
  useEffect(()=>{
    const pasted=(e:ClipboardEvent)=>{const file=[...e.clipboardData?.files??[]].find(f=>f.type.startsWith('image/'));if(file){e.preventDefault();void open(file)}};
    const hover=(e:DragEvent)=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();setOver(true)}};
    const leave=(e:DragEvent)=>{if(!e.relatedTarget)setOver(false)};
    const drop=(e:DragEvent)=>{setOver(false);if(e.dataTransfer?.files.length){e.preventDefault();void open(e.dataTransfer.files[0])}};
    addEventListener('paste',pasted);addEventListener('dragover',hover);addEventListener('dragleave',leave);addEventListener('drop',drop);
    return()=>{removeEventListener('paste',pasted);removeEventListener('dragover',hover);removeEventListener('dragleave',leave);removeEventListener('drop',drop)};
  },[]);
  const move=(i:number,x:number,y:number)=>{
    if(!image)return pins;
    const px=Math.min(image.width-1,Math.max(0,Math.round(x))),py=Math.min(image.height-1,Math.max(0,Math.round(y))),k=(py*image.width+px)*4,next=pins.map((p,n)=>n===i?{...p,x:px,y:py,hex:rgbToHex(image.data[k],image.data[k+1],image.data[k+2])}:p);
    setPins(next);return next;
  };
  const drag=(e:React.PointerEvent<HTMLButtonElement>,i:number)=>{
    if(e.type==='pointerdown'){e.currentTarget.setPointerCapture(e.pointerId);return}
    if(!image||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=frame.current!.getBoundingClientRect(),next=move(i,(e.clientX-r.left)/r.width*image.width,(e.clientY-r.top)/r.height*image.height);
    if(e.type==='pointerup')onColours(next.map(p=>p.hex));
  };
  const nudge=(e:React.KeyboardEvent,i:number)=>{
    const by={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,-3],ArrowDown:[0,3]}[e.key];
    if(by){e.preventDefault();onColours(move(i,pins[i].x+by[0],pins[i].y+by[1]).map(p=>p.hex))}
  };
  return <>
    <button className="button" onClick={()=>input.current!.click()}><ImageUp size={15}/> From a photo</button>
    <input ref={input} type="file" accept="image/*" hidden onChange={e=>{void open(e.target.files?.[0]);e.target.value=''}}/>
    {over&&<div className="drop-hint" aria-hidden="true"><p>Drop it to take its colours</p></div>}
    {image&&<div className="photo"><div className="photo-frame" ref={frame}><img src={image.url} alt="Your picture"/>
      {pins.map((p,i)=><button key={i} className="pin" style={{left:`${(p.x+.5)/image.width*100}%`,top:`${(p.y+.5)/image.height*100}%`,background:p.hex}} aria-label={`Colour ${i+1}, ${p.hex}. Move with the arrow keys`} onPointerDown={e=>drag(e,i)} onPointerMove={e=>drag(e,i)} onPointerUp={e=>drag(e,i)} onKeyDown={e=>nudge(e,i)}/>)}</div>
      <div className="photo-note"><p>Drag a pin to take a different colour. The picture stays on your device.</p><button className="button" onClick={()=>{setImage(null);setPins([])}}><X size={15}/> Close photo</button></div></div>}
  </>;
}

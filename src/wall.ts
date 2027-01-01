import brick from './textures/painted-brick.webp';
import { shotLength } from './shot';

/** Saves what is on the wall in this window as a picture: brick, sprayed places, lettering, cans and your paint. Cards and controls are left off. */
export async function saveWall(){
  const wall=new Image();wall.src=brick;await Promise.all([wall.decode(),document.fonts.ready]);
  const k=2,w=innerWidth,h=innerHeight,out=document.createElement('canvas');out.width=w*k;out.height=h*k;
  const c=out.getContext('2d')!;c.scale(k,k);
  const hero=scrollY<shotLength()+innerHeight/2?document.querySelector('.hero'):null,look=getComputedStyle(hero??document.documentElement);
  const shown=(el:Element)=>!!el.closest('.hero')===!!hero;
  c.fillStyle=look.getPropertyValue('--bg');c.fillRect(0,0,w,h);
  if(document.documentElement.dataset.look==='graffiti'){
    c.globalAlpha=1-parseFloat(look.getPropertyValue('--coat'))/100;
    for(let y=-(scrollY%680);y<h;y+=680)for(let x=0;x<w;x+=680)c.drawImage(wall,x,y,680,680);
    c.globalAlpha=1;
  }
  const paste=(query:string)=>{for(const el of document.querySelectorAll<HTMLCanvasElement>(query)){const r=el.getBoundingClientRect();if(el.width&&r.width&&shown(el)&&r.bottom>0&&r.top<h)c.drawImage(el,r.left,r.top,r.width,r.height)}};
  paste('.paint-layer[data-under][data-painted]');
  if(!hero||scrollY<innerHeight*.35)paste('.sprayed canvas');
  c.textBaseline='alphabetic';
  for(const el of document.querySelectorAll('main :is(h1,h2,h3,dt),.swatch-details .mono')){
    if(!shown(el)||el.closest('.card')||(hero&&scrollY>innerHeight*.35))continue;
    const texts=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    for(let node=texts.nextNode();node;node=texts.nextNode()){
      const style=getComputedStyle(node.parentElement!),range=document.createRange();
      c.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;c.fillStyle=style.color;
      for(const word of node.textContent!.matchAll(/\S+/g)){
        range.setStart(node,word.index);range.setEnd(node,word.index+word[0].length);
        const r=range.getBoundingClientRect(),m=c.measureText(word[0]);
        if(r.bottom>0&&r.top<h)c.fillText(word[0],r.left,r.top+(r.height-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2+m.fontBoundingBoxAscent,r.width);
      }
    }
  }
  paste('.stage'); // the cans stand in front of the headline
  paste('.paint-layer:not([data-under])');
  const blob=await new Promise<Blob|null>(done=>out.toBlob(done,'image/png'));if(!blob)throw new Error('No image');
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='chromatic-38-wall.png';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

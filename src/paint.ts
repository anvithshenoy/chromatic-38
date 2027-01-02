/** Paint that sticks to the page. Each surface has its own canvas, so paint scrolls, scales and fades with what it is on. */
const layers=new Map<HTMLCanvasElement,(make?:boolean)=>void>();
type Drip={ctx:CanvasRenderingContext2D;x:number;y:number;left:number;width:number;hex:string};
let drips:Drip[]=[],last:{x:number;y:number}|null=null,dwell=0;

/** `data-under` layers lie behind the words. They are as big as the page, so they are only given pixels once painted on. */
export function addLayer(canvas:HTMLCanvasElement){
  const fit=(make=canvas.dataset.under===undefined||canvas.dataset.painted!==undefined)=>{
    if(!make)return;
    const width=canvas.offsetWidth,scale=Math.min(1,8000/canvas.offsetHeight),height=Math.round(canvas.offsetHeight*scale); // browsers refuse very tall canvases
    if(!width||!height||(canvas.width===width&&canvas.height===height))return;
    const old=canvas.dataset.painted===undefined?null:document.createElement('canvas');
    if(old){old.width=canvas.width;old.height=canvas.height;old.getContext('2d')!.drawImage(canvas,0,0)}
    canvas.width=width;canvas.height=height;if(old)canvas.getContext('2d')!.drawImage(old,0,0);
  };
  layers.set(canvas,fit);
  const sizes=new ResizeObserver(()=>fit());sizes.observe(canvas);
  return()=>{sizes.disconnect();layers.delete(canvas);undos=undos.filter(u=>u.layer!==canvas);redos=redos.filter(u=>u.layer!==canvas);drips=drips.filter(d=>d.ctx.canvas!==canvas)};
}
type Undo={layer:HTMLCanvasElement;copy:HTMLCanvasElement;painted:boolean;stroke:number};
let undos:Undo[]=[],redos:Undo[]=[],stroke=0;
export const beginStroke=()=>{stroke++};
function snapshot(layer:HTMLCanvasElement,at:number):Undo{
  const copy=document.createElement('canvas');copy.width=layer.width;copy.height=layer.height;copy.getContext('2d')!.drawImage(layer,0,0);
  return {layer,copy,painted:layer.dataset.painted!==undefined,stroke:at};
}
function remember(layer:HTMLCanvasElement){
  if(undos.some(u=>u.stroke===stroke&&u.layer===layer))return;
  undos=[...undos,snapshot(layer,stroke)].slice(-6);redos=[]; // each copy is as big as the page
}
/** Puts the newest stroke in `list` back as it was, and returns what it replaced so that the step can be reversed. */
function restore(list:Undo[]){
  const at=list.at(-1)!.stroke;
  return list.filter(u=>u.stroke===at).map(u=>{
    const now=snapshot(u.layer,at),c=u.layer.getContext('2d')!;c.clearRect(0,0,u.layer.width,u.layer.height);c.drawImage(u.copy,0,0);drips=drips.filter(d=>d.ctx.canvas!==u.layer);
    if(u.painted)u.layer.dataset.painted='';else delete u.layer.dataset.painted;
    return now;
  });
}
/** Takes back the last stroke, or the last wipe. Returns whether there was one. */
export function undoStroke(){
  if(!undos.length)return false;
  const at=undos.at(-1)!.stroke;redos=[...redos,...restore(undos)];undos=undos.filter(u=>u.stroke!==at);return true;
}
/** Puts back what was last undone, until something new is sprayed. */
export function redoStroke(){
  if(!redos.length)return false;
  const at=redos.at(-1)!.stroke;undos=[...undos,...restore(redos)];redos=redos.filter(u=>u.stroke!==at);return true;
}
export function wipe(){beginStroke();const painted=[...layers.keys()].filter(c=>c.dataset.painted!==undefined);painted.forEach(remember);drips=drips.filter(d=>!layers.has(d.ctx.canvas as HTMLCanvasElement));for(const c of painted){c.getContext('2d')!.clearRect(0,0,c.width,c.height);delete c.dataset.painted}}
export const lift=()=>{last=null;dwell=0};

const around=()=>(Math.random()+Math.random()+Math.random()-1.5)/1.5; // denser towards the middle

/** Sprays at a point in the window, filling in from the previous point of the stroke. */
/** How paint leaves the can: `splatter` throws drops without mist, `blend` mixes with paint already there, `under` goes behind the words. */
export type Nozzle={size:number;splatter?:boolean;blend?:boolean;under?:boolean};
export function spray(x:number,y:number,hex:string,seconds:number,{size,splatter,blend,under}:Nozzle){
  // The layer added last is on top: the page slides over the hero.
  const layer=[...layers.keys()].reverse().find(c=>{if((c.dataset.under!==undefined)!==!!under)return false;const r=c.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom});
  if(layer)layers.get(layer)!(true);
  if(!layer?.width){last=null;return}
  const r=layer.getBoundingClientRect(),ctx=layer.getContext('2d')!,px=(x-r.left)/r.width*layer.width,py=(y-r.top)/r.height*layer.height;
  remember(layer);layer.dataset.painted='';
  const still=last!==null&&Math.hypot(px-last.x,py-last.y)<3;dwell=still?dwell+seconds:0;
  const from=last??{x:px,y:py},far=Math.hypot(px-from.x,py-from.y),steps=Math.min(60,Math.max(1,Math.ceil(far/7/size)));
  ctx.fillStyle=hex;if(blend)ctx.globalCompositeOperation='multiply';
  for(let i=1;i<=steps;i++){
    const cx=from.x+(px-from.x)*i/steps,cy=from.y+(py-from.y)*i/steps;
    // Held still, only droplets keep landing: stacking the soft stamp would turn it into a hard disc.
    if(splatter){for(let n=0;n<3;n++){ctx.globalAlpha=.9;ctx.beginPath();ctx.arc(cx+around()*95,cy+around()*95,1+Math.random()**5*13,0,7);ctx.fill()}ctx.globalAlpha=1;continue}
    if(dwell<.2){
      const sx=cx+around()*4*size,sy=cy+around()*4*size,reach=30*size,soft=ctx.createRadialGradient(sx,sy,0,sx,sy,reach);soft.addColorStop(0,hex+'3d');soft.addColorStop(.55,hex+'1f');soft.addColorStop(1,hex+'00');
      ctx.fillStyle=soft;ctx.fillRect(sx-reach,sy-reach,reach*2,reach*2);ctx.fillStyle=hex;
    }
    for(let n=0;n<14;n++){ctx.globalAlpha=.25+Math.random()*.6;ctx.beginPath();ctx.arc(cx+around()*52*size,cy+around()*52*size,.3+Math.random()**3*1.7*Math.sqrt(size),0,7);ctx.fill()}
    ctx.globalAlpha=1;
  }
  ctx.globalCompositeOperation='source-over';
  // Paint held in one place builds up and runs.
  if(dwell>.6){dwell=.3;drips.push({ctx,x:px+around()*20*size,y:py+6,left:40+Math.random()*130,width:1.6+Math.random()*2.4,hex})}
  last={x:px,y:py};
}
/** A place on the page the can sprays by itself once it scrolls into view: filled row by row, or traced around as a frame. */
type Spot={box:HTMLElement;canvas:HTMLCanvasElement;index:number;colour:string;frame:boolean;stamp:HTMLCanvasElement;reach:number;bleed:number;width:number;height:number;length:number;done:number;finished:boolean;runs:{at:number;left:number;width:number}[];old?:HTMLCanvasElement};
const spots:Spot[]=[],RUN=70;
let current:Spot|undefined;

function makeStamp(colour:string,reach:number){
  const size=Math.ceil(reach*1.4),stamp=document.createElement('canvas');stamp.width=stamp.height=size*2;
  const c=stamp.getContext('2d')!,soft=c.createRadialGradient(size,size,0,size,size,reach);
  soft.addColorStop(0,colour+'f2');soft.addColorStop(.5,colour+'d0');soft.addColorStop(.75,colour+'40');soft.addColorStop(1,colour+'00');
  c.fillStyle=soft;c.fillRect(0,0,size*2,size*2);c.fillStyle=colour;
  for(let n=0;n<26;n++){const a=Math.random()*7,d=reach*(.7+Math.random()*.65);c.globalAlpha=.25+Math.random()*.6;c.beginPath();c.arc(size+Math.cos(a)*d,size+Math.sin(a)*d,.3+Math.random()**3*1.5,0,7);c.fill()}
  return stamp;
}
/** The can's place after `d` pixels, measured from the corner of the box. */
function along(s:Pick<Spot,'width'|'height'|'length'|'frame'>,d:number){
  const {width:w,height:h}=s;
  if(s.frame){
    if(d<w)return {x:d,y:0};if(d<w+h)return {x:w,y:d-w};if(d<w*2+h)return {x:w*2+h-d,y:h};return {x:0,y:Math.max(0,(w+h)*2-d)};
  }
  const rows=Math.round(s.length/w),row=Math.min(rows-1,Math.floor(d/w)),t=Math.min(w,d-row*w),x=row%2?w-t:t;
  return {x,y:(row+.5)*h/rows+Math.sin(x*.025+row)*h/rows*.07};
}
function lay(s:Pick<Spot,'canvas'|'reach'|'stamp'|'bleed'|'width'|'height'|'length'|'frame'>,from:number,to:number){
  const c=s.canvas.getContext('2d')!,by=s.reach*.28,half=s.stamp.width/2;
  for(let k=Math.ceil(from/by);k*by<to;k++){const p=along(s,k*by);c.save();c.translate(p.x+s.bleed,p.y+s.bleed);c.rotate(k*2.4);c.drawImage(s.stamp,-half,-half);c.restore()}
}
function finish(s:Spot,wet:boolean){
  const old=s.old;if(old){s.old=undefined;old.style.opacity='0';setTimeout(()=>old.remove(),500)}
  s.finished=true;s.box.dataset.painted='';if(current===s)current=undefined;
  const ctx=s.canvas.getContext('2d')!,row=s.height/Math.round(s.length/s.width);
  // Layers of translucent paint round to a shade or two off, and a swatch has to show its exact colour.
  if(!s.frame&&s.height>row){ctx.fillStyle=s.colour;ctx.fillRect(s.bleed+row*.35,s.bleed+row*.2,s.width-row*.7,s.height-row*.4)}
  for(const run of s.runs){
    const drip={ctx,x:s.bleed+run.at*s.width,y:s.bleed+s.height-(s.frame?0:s.reach*.3),left:run.left,width:run.width,hex:s.colour};
    if(wet)drips.push(drip);else{ctx.fillStyle=s.colour;ctx.beginPath();ctx.roundRect(drip.x-drip.width/2,drip.y,drip.width,drip.left,drip.width/2);ctx.fill()}
  }
}
const makeRuns=(count:number)=>Array.from({length:count},()=>({at:.06+Math.random()*.88,left:14+Math.random()*(RUN-24),width:2+Math.random()*2}));
/** Starts a place again in a new colour. The old paint stays underneath until it is covered. */
function respray(s:Spot,colour:string){
  s.colour=colour;if(!s.width)return;
  s.stamp=makeStamp(colour,s.reach);if(!s.done)return;
  const under=document.createElement('canvas');under.width=s.canvas.width;under.height=s.canvas.height;under.style.cssText=s.canvas.style.cssText;
  const c=under.getContext('2d')!;if(s.old){c.drawImage(s.old,0,0);s.old.remove()}c.drawImage(s.canvas,0,0);
  s.box.prepend(under);s.old=under;drips=drips.filter(d=>d.ctx.canvas!==s.canvas);
  s.canvas.getContext('2d')!.clearRect(0,0,s.canvas.width,s.canvas.height);
  s.done=0;s.finished=false;s.runs=makeRuns(s.runs.length);dispatchEvent(new Event('spot'));
}
function fitSpot(s:Spot,instant:boolean){
  const w=s.box.offsetWidth,h=s.box.offsetHeight;if(!w||!h||(w===s.width&&h===s.height))return;
  const share=s.length?s.done/s.length:0,rows=Math.max(1,Math.round(h/64));
  s.width=w;s.height=h;s.length=s.frame?(w+h)*2:rows*w;s.done=instant?s.length:share*s.length;
  s.reach=s.frame?52:Math.min(64,Math.max(12,h/rows*.78));s.bleed=Math.ceil(s.reach*1.4);s.stamp=makeStamp(s.colour,s.reach);
  s.old?.remove();s.old=undefined;s.canvas.width=w+s.bleed*2;s.canvas.height=h+s.bleed*2+RUN;s.canvas.style.cssText=`left:${-s.bleed}px;top:${-s.bleed}px`;
  drips=drips.filter(d=>d.ctx.canvas!==s.canvas);lay(s,0,s.done);if(instant||s.finished)finish(s,false);
  dispatchEvent(new Event('spot')); // wakes the can, which sleeps when there is nothing to spray
}
export function addSpot(box:HTMLElement,canvas:HTMLCanvasElement,{index,colour,frame,instant}:{index:number;colour:string;frame:boolean;instant:boolean}){
  const s:Spot={box,canvas,index,colour,frame,stamp:canvas,reach:0,bleed:0,width:0,height:0,length:0,done:0,finished:false,
    runs:makeRuns(frame?4:2)};let wait=0;
  spots.push(s);const sizes=new ResizeObserver(()=>fitSpot(s,instant));sizes.observe(box);
  return {
    recolour(next:string,at:number){
      s.index=at;clearTimeout(wait);if(next===s.colour)return;
      if(!instant){wait=window.setTimeout(()=>respray(s,next),180);return} // a dragged colour picker changes many times a second
      s.colour=next;if(!s.width)return;
      const c=canvas.getContext('2d')!;c.save();c.globalCompositeOperation='source-in';c.fillStyle=next;c.fillRect(0,0,canvas.width,canvas.height);c.restore();
    },
    remove(){clearTimeout(wait);s.old?.remove();sizes.disconnect();spots.splice(spots.indexOf(s),1);drips=drips.filter(d=>d.ctx.canvas!==canvas);if(current===s)current=undefined},
  };
}
/** Sprays the places in view, one after another. `can` is where the can is; without one, nothing waits for it to arrive. */
export function spraySpots(seconds:number,can:{x:number;y:number}|null){
  const waiting:{s:Spot;r:DOMRect}[]=[];
  for(const s of spots){
    if(s.finished||!s.width)continue;
    const r=s.box.getBoundingClientRect(),covered=scrollY>innerHeight*.35&&s.box.closest('.hero'); // the headline fades while the pinned hero stays put
    if(r.bottom<0||covered){lay(s,s.done,s.length);s.done=s.length;finish(s,false)}
    else if(r.top<innerHeight*.88)waiting.push({s,r});
  }
  if(!waiting.length)return null;
  waiting.sort((a,b)=>Math.abs(a.r.top-b.r.top)>30?a.r.top-b.r.top:a.r.left-b.r.left);
  const {s,r}=waiting.find(w=>w.s===current)??waiting[0];current=s;
  const place=(d:number)=>{const p=along(s,d),k=r.width/s.width;return {x:Math.min(innerWidth-60,Math.max(8,r.left+p.x*k)),y:Math.min(innerHeight-20,Math.max(20,r.top+p.y*k))}};
  const start=place(s.done);
  if(can&&!s.done&&Math.hypot(can.x-start.x,can.y-start.y)>70)return {...start,index:s.index,on:false};
  const to=Math.min(s.length,s.done+Math.max(1000,s.length*1.15)*(1+waiting.length*.3)*seconds);
  lay(s,s.done,to);s.done=to;if(to>=s.length)finish(s,true);
  return {...place(to),index:s.index,on:true};
}
type Cover=Parameters<typeof lay>[0]&{colour:string;page:number;tint?:HTMLElement;start?:number;done:number;change:()=>void};
let cover:Cover|undefined;
const COVER_TIME=1050,CLEAR_TIME=800;
/** A wide, feathered puff. Many of them build up slowly, so the spread has no edge to see. */
function makeMist(colour:string,reach:number){
  const size=Math.ceil(reach*1.25),mist=document.createElement('canvas');mist.width=mist.height=size*2;
  const c=mist.getContext('2d')!,soft=c.createRadialGradient(size,size,0,size,size,reach);
  for(let i=0;i<=10;i++)soft.addColorStop(i/10,colour+Math.round(150*(1-(i/10)**2)**3).toString(16).padStart(2,'0'));
  c.fillStyle=soft;c.fillRect(0,0,size*2,size*2);c.fillStyle=colour;
  for(let n=0;n<90;n++){const a=Math.random()*7,d=.45+Math.random()*.75;c.globalAlpha=(1.25-d)*.4*Math.random();c.beginPath();c.arc(size+Math.cos(a)*d*reach,size+Math.sin(a)*d*reach,.4+Math.random()**2*1.1,0,7);c.fill()}
  return mist;
}
/** The paint clears from the bottom up, the way it went on, behind a soft edge as tall as half the window. */
function clearCover(){
  const {canvas:old,tint}=cover!;cover=undefined;
  old.style.mask='linear-gradient(#000 40%,transparent 60%) 0 0/100% 250%';
  old.animate({maskPosition:['0 0','0 100%']},{duration:CLEAR_TIME,delay:40,easing:'cubic-bezier(.45,0,.55,1)',fill:'both'}).onfinish=()=>{old.remove();tint?.remove()};
}
/** Keeps paint that lies on the page, as on touch screens, over the window and the clock above it without making the page longer. */
const CLOCK=80;
const followWindow=(c:HTMLCanvasElement,page:number)=>{if(getComputedStyle(c).position==='absolute')c.style.top=`${Math.min(scrollY-CLOCK,page-c.offsetHeight)}px`};
/** Sprays over the whole window, calls `change` once nothing shows through, then clears. Called again before that, it gives up and changes nothing. */
export function sprayScreen(colour:string,change:()=>void){
  if(cover)return clearCover();
  const page=document.documentElement.scrollHeight,canvas=document.createElement('canvas');canvas.className='screen-paint';canvas.ariaHidden='true';canvas.style.maxHeight=`${page+CLOCK}px`;document.body.append(canvas);followWindow(canvas,page);
  const w=canvas.width=canvas.offsetWidth,h=canvas.height=canvas.offsetHeight,rows=Math.max(3,Math.round(h/190)),reach=h/rows*1.3,past=reach*.4; // each stroke turns past the edge of the window
  canvas.getContext('2d')!.setTransform(-1,0,0,-1,w,h); // rows run from the bottom right corner, where the can is docked
  cover={canvas,width:w+past*2,height:h+past*2,length:rows*(w+past*2),reach,stamp:makeMist(colour,reach),bleed:-past,frame:false,colour,page,done:0,change};
  dispatchEvent(new Event('spot'));
}
/** Moves the paint over the window on, by the clock so that a slow device skips ahead instead of waiting. Returns where the can is, or null when there is nothing to cover. */
export function coverScreen(time:number){
  if(!cover)return null;
  const c=cover,share=Math.min(1,(time-(c.start??=time))/COVER_TIME),to=c.length*(1-Math.cos(share*Math.PI))/2,p=along(c,to),{width,height}=c.canvas;followWindow(c.canvas,c.page);lay(c,c.done,to);c.done=to;
  if(share>.75&&!c.tint&&getComputedStyle(c.canvas).position==='absolute'){ // iPhone Safari colours the strip behind the clock like whatever is fixed to the top edge
    c.tint=document.createElement('i');c.tint.className='screen-tint';c.tint.ariaHidden='true';c.tint.style.background=c.colour;document.body.append(c.tint);
  }
  if(share>.6){ // thin places fill in bit by bit, so the last coat does not show as a jump
    const ctx=c.canvas.getContext('2d')!;ctx.fillStyle=c.colour;ctx.globalAlpha=share===1?1:(share-.6)*.6;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;
  }
  if(share===1){c.change();clearCover()}
  return {x:width-p.x-c.bleed,y:height-p.y-c.bleed+c.canvas.getBoundingClientRect().top,on:true,colour:c.colour};
}
/** Moves running paint on. Returns whether any is still wet. */
export function runDrips(seconds:number){
  drips=drips.filter(d=>{
    const move=Math.min(d.left,(20+d.left*.9)*seconds);
    d.ctx.fillStyle=d.hex;d.ctx.fillRect(d.x-d.width/2,d.y,d.width,move+.5);d.y+=move;d.left-=move;
    d.ctx.beginPath();d.ctx.arc(d.x,d.y,d.width*.75,0,7);d.ctx.fill();
    return d.left>.5;
  });
  return drips.length>0;
}

import { drawArt, type Style } from './art.ts';
import { shapeSvg, type Tools } from './css.ts';
import { inkOn } from './colorEngine.ts';
import { fontOf, fontStack } from './pairs.ts';

export type Picture=Style|'pattern'|'shape';
export type Poster={headline:string;line:string;picture:Picture;ground:number;seed:number};

/** The largest size at which the words fit the box, and where the lines break. `measure` gives a width at size 1. */
export function fitText(text:string,width:number,height:number,largest:number,leading:number,measure:(text:string)=>number){
  const words=text.trim().split(/\s+/).filter(Boolean);if(!words.length)return {size:0,lines:[]};
  for(let size=largest;;size*=.96){
    const lines:string[]=[];
    for(const word of words){const last=lines.length-1,longer=`${lines[last]} ${word}`;if(last>=0&&measure(longer)*size<=width)lines[last]=longer;else lines.push(word)}
    if(lines.length*size*leading<=height&&lines.every(l=>measure(l)*size<=width)||size<1)return {size,lines};
  }
}

function drawPattern(c:CanvasRenderingContext2D,w:number,h:number,{style,gap,thick,turn}:Tools['pattern'],ink:string,scale:number){
  const step=gap*scale,wide=Math.max(scale,step*thick/100),far=Math.ceil(Math.hypot(w,h)/2/step)*step;
  c.fillStyle=ink;c.translate(w/2,h/2);
  if(style==='dots'){for(let y=-far,row=0;y<=far;y+=step/2,row++)for(let x=-far+(row%2)*step/2;x<=far;x+=step){c.beginPath();c.arc(x,y,wide/2,0,7);c.fill()}}
  else if(style==='checks'){for(let y=-far,row=0;y<=far;y+=step,row++)for(let x=-far+(row%2)*step;x<=far;x+=step*2)c.fillRect(x,y,step,step)}
  else for(const more of style==='grid'?[0,90]:[0]){c.save();c.rotate((turn+more)*Math.PI/180);for(let y=-far;y<=far;y+=step)c.fillRect(-far,y,far*2,wide);c.restore()}
}

function drawShape(c:CanvasRenderingContext2D,w:number,h:number,shape:Tools['shape'],hex:string){
  const blob=shape.style==='blob',side=Math.max(w*.8,Math.min(w,h)*.94); // big enough to run off the corner
  if(blob){c.translate(w-side*.86,Math.max(0,(h-side)/2));c.scale(side/200,side/200)}else c.scale(w/1200,h/200);
  c.fillStyle=hex;
  for(const [,d,fade] of shapeSvg(shape).matchAll(/ d="([^"]+)"(?: opacity="([\d.]+)")?/g)){c.globalAlpha=Number(fade??1);c.fill(new Path2D(d))}
}

/** Words on a flat colour, where they are always readable, over a picture that takes the rest. The fonts must be loaded first. */
export function drawPoster(c:CanvasRenderingContext2D,w:number,h:number,colors:readonly string[],tools:Tools,{headline,line,picture,ground,seed}:Poster){
  const edge=w*.07,back=colors[ground%colors.length],other=(i:number)=>{const hex=colors[i%colors.length];return hex===back?colors.find(x=>x!==back)??inkOn(back):hex},ink=inkOn(back),{heading,body}=tools.fonts;
  const widthIn=(font:string)=>(text:string)=>{c.font=font.replace('SIZE','100px');return c.measureText(text).width/100};
  const big=`${fontOf(heading).weight} SIZE ${fontStack(heading)}`,small=`500 SIZE ${fontStack(body)}`,room=w-edge*2;
  const sub=fitText(line,room,h*.1,w*.036,1.35,widthIn(small)),gap=sub.lines.length&&headline.trim()?w*.035:0;
  const title=fitText(headline,room,h*.6-edge*2-gap-sub.lines.length*sub.size*1.35,w*.2,1.04,widthIn(big));
  c.save();c.fillStyle=back;c.fillRect(0,0,w,h);c.fillStyle=ink;c.textAlign='left';c.textBaseline='alphabetic';
  let y=edge;
  c.font=big.replace('SIZE',`${title.size}px`);for(const text of title.lines){c.fillText(text,edge,y+title.size*.84);y+=title.size*1.04}
  y+=gap;c.font=small.replace('SIZE',`${sub.size}px`);for(const text of sub.lines){c.fillText(text,edge,y+sub.size);y+=sub.size*1.35}
  const top=Math.round(y>edge?y+edge:0),tall=h-top;
  c.beginPath();c.rect(0,top,w,tall);c.clip();c.translate(0,top);
  if(picture==='pattern')drawPattern(c,w,tall,tools.pattern,other(tools.pattern.colour),w/540);
  else if(picture==='shape')drawShape(c,w,tall,{...tools.shape,seed:seed||tools.shape.seed},other(tools.shape.colour));
  else drawArt(c,w,tall,colors,picture,seed);
  c.restore();
}

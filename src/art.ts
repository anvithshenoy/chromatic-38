import { hexToOklab, mix } from './colorEngine.ts';

export type Style='spray'|'tiles'|'ridges';
/** Repeatable randomness: the same seed draws the same picture at any size. */
export function dice(seed:number){let a=seed|0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const around=(r:()=>number)=>(r()+r()+r()-1.5)/1.5;

export function drawArt(c:CanvasRenderingContext2D,w:number,h:number,colors:readonly string[],style:Style,seed:number){
  const r=dice(seed),u=Math.min(w,h),byLight=[...colors].sort((a,b)=>hexToOklab(a).L-hexToOklab(b).L),pick=()=>colors[Math.floor(r()*colors.length)];
  c.save();
  if(style==='spray'){
    const night=r()<.6,ground=night?mix(byLight[0],'#000000',.55):mix(byLight[byLight.length-1],'#FFFFFF',.7);
    c.fillStyle=ground;c.fillRect(0,0,w,h);
    const order=[...colors].sort(()=>r()-.5);
    for(let n=0;n<Math.max(5,colors.length+1);n++){
      const hex=order[n%order.length],reach=u*(.07+r()*.13),stamp=document.createElement('canvas');stamp.width=stamp.height=Math.ceil(reach*2);
      const s=stamp.getContext('2d')!,soft=s.createRadialGradient(reach,reach,0,reach,reach,reach);soft.addColorStop(0,hex+'b0');soft.addColorStop(.5,hex+'60');soft.addColorStop(1,hex+'00');s.fillStyle=soft;s.fillRect(0,0,reach*2,reach*2);
      // One sweep of the arm: a curve across the wall.
      const p=Array.from({length:4},(_,i)=>({x:w*(i/3*1.2-.1+around(r)*.15),y:h*(.12+r()*.76)})),flip=r()<.5;if(flip)p.reverse();
      const on=(t:number)=>{const k=1-t,f=[k*k*k,3*k*k*t,3*k*t*t,t*t*t];return {x:p.reduce((v,q,i)=>v+q.x*f[i],0),y:p.reduce((v,q,i)=>v+q.y*f[i],0)}};
      for(let i=0;i<=150;i++){const {x,y}=on(i/150);c.drawImage(stamp,x-reach,y-reach)}
      c.fillStyle=hex;
      for(let i=0;i<900;i++){const {x,y}=on(r()),spread=reach*2.3;c.globalAlpha=.3+r()*.6;c.beginPath();c.arc(x+around(r)*spread,y+around(r)*spread,u*(.0006+r()**4*.005),0,7);c.fill()}
      c.globalAlpha=1;c.strokeStyle=hex;c.lineCap='round';
      for(let i=0;i<3;i++){const {x,y}=on(.1+r()*.8);c.lineWidth=u*(.003+r()*.005);c.beginPath();c.moveTo(x,y);c.lineTo(x,y+reach*(1+r()*2.2));c.stroke()}
    }
  }else if(style==='tiles'){
    const cell=Math.round(u/(4+Math.floor(r()*3))),columns=Math.ceil(w/cell),rows=Math.ceil(h/cell),left=Math.round((w-columns*cell)/2),top=Math.round((h-rows*cell)/2);
    for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
      const a=pick();let b=pick();if(b===a)b=colors[(colors.indexOf(a)+1)%colors.length];
      const kind=r(),turn=Math.floor(r()*4);
      c.save();c.translate(left+x*cell+cell/2,top+y*cell+cell/2);c.rotate(turn*Math.PI/2);c.fillStyle=a;c.fillRect(-cell/2,-cell/2,cell,cell);c.fillStyle=b;c.beginPath();
      if(kind<.45){c.moveTo(-cell/2,-cell/2);c.arc(-cell/2,-cell/2,cell,0,Math.PI/2)}
      else if(kind<.7)c.arc(0,-cell/2,cell/2,0,Math.PI);
      else if(kind<.85)c.arc(0,0,cell*.3,0,7);
      else{c.moveTo(-cell/2,-cell/2);c.lineTo(cell/2,cell/2);c.lineTo(-cell/2,cell/2)}
      c.fill();c.restore();
    }
  }else{
    const sky=c.createLinearGradient(0,0,0,h),pale=byLight[byLight.length-1];sky.addColorStop(0,mix(pale,'#FFFFFF',.25));sky.addColorStop(1,mix(pale,byLight[byLight.length-2]??pale,.6));c.fillStyle=sky;c.fillRect(0,0,w,h);
    const sun=colors.reduce((a,b)=>{const s=(x:string)=>{const o=hexToOklab(x);return Math.hypot(o.a,o.b)};return s(b)>s(a)?b:a});
    c.fillStyle=sun;c.beginPath();c.arc(w*(.2+r()*.6),h*(.24+r()*.12),u*(.09+r()*.08),0,7);c.fill();
    const layers=Math.max(6,colors.length+2);
    for(let n=0;n<layers;n++){
      const t=n/(layers-1)*(byLight.length-1),i=Math.min(byLight.length-2,Math.floor(t)),hex=mix(byLight[byLight.length-1-i],byLight[byLight.length-2-i],t-i+.12>1?1:t-i+.12);
      const waves=Array.from({length:4},(_,k)=>({f:(k+1)*(1+r())*1.7,p:r()*6.3,a:.06/(k+1)}));
      c.fillStyle=hex;c.beginPath();c.moveTo(0,h);
      for(let x=0;x<=200;x++)c.lineTo(x/200*w,h*(.42+n/layers*.55+waves.reduce((v,q)=>v+Math.sin(x/200*q.f*Math.max(1,w/h)+q.p)*q.a,0)));
      c.lineTo(w,h);c.fill();
    }
  }
  c.restore();
}

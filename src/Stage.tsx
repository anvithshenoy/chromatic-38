import { useEffect, useRef } from 'react';
import { animate, motionValue, useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import { inkOn, type Swatch } from './colorEngine';
import { CAN_SCALE, loadCan, makeValve, paintable, studioLight } from './can';
import { ramp, shotLength } from './shot';

const MAX=8,PERSPECTIVE=1200,DISTANCE=7,TILT=12*Math.PI/180;
const PX=PERSPECTIVE/DISTANCE; // CSS pixels per unit at the centre of the scene

function beam(){
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{tint:{value:new THREE.Color()}},
    vertexShader:'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:'uniform vec3 tint;varying vec2 vUv;varying vec3 vN,vV;void main(){float edge=pow(abs(dot(normalize(vN),normalize(vV))),2.5);gl_FragColor=vec4(tint,edge*pow(vUv.y,1.6)*smoothstep(0.,.25,vUv.y)*.3);}'});
  const cone=new THREE.ConeGeometry(1.7,8,48,1,true);cone.translate(0,-4,0);cone.rotateX(-Math.PI/2);
  return new THREE.Mesh(cone,material);
}

/** The label as a loose sheet, for when the can comes apart. */
function label(){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=430;
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.034,.034,.056,32,1,true,-.95,1.9),new THREE.MeshStandardMaterial({map,roughness:.6,side:THREE.DoubleSide}));let shown='';
  return {mesh,dispose:()=>{mesh.geometry.dispose();mesh.material.dispose();map.dispose()},print(s:Swatch){
    if(shown===s.role+s.hex)return;shown=s.role+s.hex;
    const c=canvas.getContext('2d')!;c.fillStyle=s.hex;c.fillRect(0,0,512,430);c.fillStyle=inkOn(s.hex);c.textAlign='center';
    c.font="700 92px 'Instrument Sans'";c.fillText(s.role,256,165,450);c.font="600 78px 'Instrument Sans'";c.fillText(s.hex,256,280,450);c.font="500 40px 'Instrument Sans'";c.fillText('Chromatic 38',256,360,450);
    map.needsUpdate=true;
  }};
}

/** Where can i of n stands: one staggered row, or two rows once it gets crowded. */
export function canSlot(i:number,n:number){
  const front=n>5?Math.ceil(n/2):n,back=i>=front,row=back?n-front:front,at=back?i-front:i;
  return {x:(at-(row-1)/2)*.8,z:(back?-1.05:.25)-(at%2)*.42};
}

/** One real spray can per swatch. Renders on demand, so an idle or offscreen stage costs nothing. */
export default function Stage({palette,held,onTake}:{palette:Swatch[];held:number|null;onTake:(index:number,x:number,y:number)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const latest=useRef(palette),away=useRef(held),take=useRef(onTake);
  const update=useRef<((p:Swatch[])=>void)|null>(null);
  const still=useReducedMotion();
  useEffect(()=>{
    const el=canvas.current!,hero=el.parentElement!;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({canvas:el,alpha:true,antialias:true,preserveDrawingBuffer:true /* for saving the wall */,powerPreference:'high-performance'})}catch{return} // the hero's CSS lighting stands in
    renderer.toneMapping=THREE.NeutralToneMapping; // made to keep product colours true
    renderer.shadowMap.enabled=true;
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),rig=new THREE.Group(),mirror=new THREE.Group();
    const room=studioLight(renderer);scene.environment=room.texture;scene.environmentIntensity=.55;
    mirror.scale.y=-1;rig.add(mirror);scene.add(rig);
    const key=new THREE.SpotLight('#fff4e6',190,0,.5,.7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0004;key.shadow.normalBias=.02;key.shadow.radius=5;key.target.position.set(0,.9,0);
    const rims=[-1,1].map(side=>{const light=new THREE.SpotLight('#fff',260,0,.5,.8),shaft=beam();light.position.set(side*4.2,5.4,-3.6);light.target.position.set(0,.6,0);shaft.position.copy(light.position);shaft.lookAt(side*-.9,-.6,.3);rig.add(light,light.target,shaft);return {light,shaft}});
    scene.add(key,key.target);
    const fade=document.createElement('canvas');fade.width=fade.height=256;{const c=fade.getContext('2d')!,g=c.createRadialGradient(128,128,20,128,128,128);g.addColorStop(0,'#ddd');g.addColorStop(.45,'#888');g.addColorStop(1,'#000');c.fillStyle=g;c.fillRect(0,0,256,256)}
    const fadeMap=new THREE.CanvasTexture(fade);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(6,64),new THREE.MeshStandardMaterial({color:'#17181d',roughness:.55,metalness:.2,transparent:true,alphaMap:fadeMap,envMapIntensity:.25}));
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;rig.add(floor);

    const pitch=motionValue(0),yaw=motionValue(0);
    type Can={open:ReturnType<typeof motionValue<number>>;turn:ReturnType<typeof motionValue<number>>;turns:number;hex:string;paint:THREE.Color;ink:THREE.Color;slot:THREE.Vector3;at:THREE.Vector3;shown:boolean;skin:ReturnType<typeof paintable>;bodies:THREE.Group[]};
    const cans:Can[]=[];
    let frame=0,last=0,slow=0,quality=1,visible=true,fit=1,fitGoal=1,gone=false,shot=0;
    let wide={x:0,y:0},w=1,h=1;
    const {valve,nozzle}=makeValve(),sheet=label();rig.add(valve,sheet.mesh);valve.visible=sheet.mesh.visible=false;
    const lamp=[new THREE.Color(),new THREE.Color()];

    const draw=(time:number)=>{
      frame=0;
      const gap=last?time-last:16;last=time;
      // A slow GPU drops resolution while moving; the settled frame below is always sharp.
      if(gap>28){if(++slow>3&&quality>.5){quality*=.75;slow=0;size()}}else slow=0;
      const ease=still?1:1-Math.exp(-Math.min(gap,50)/1000*7);let busy=false;
      const toward=(c:THREE.Color,goal:THREE.Color)=>{if(Math.abs(c.r-goal.r)+Math.abs(c.g-goal.g)+Math.abs(c.b-goal.b)>.004){c.lerp(goal,ease);busy=true}else c.copy(goal)};
      if(Math.abs(fit-fitGoal)>.002){fit+=(fitGoal-fit)*ease;busy=true}else fit=fitGoal;
      // The camera: wide, then in close on the first can, then back while the can comes apart.
      const length=shotLength(),shotGoal=length?Math.min(1,scrollY/length):0;
      if(Math.abs(shot-shotGoal)>.0008){shot+=(shotGoal-shot)*(still?1:1-Math.exp(-Math.min(gap,50)/1000*11));busy=true}else shot=shotGoal;
      const {lerp}=THREE.MathUtils,push=ramp(shot,0,.42),apart=ramp(shot,.5,.82),phone=w<=700;
      const size3d=lerp(lerp(fit,Math.min(h*.95/(2.2*PX),w*.55/(.75*PX)),push),(phone?.4:.7)*h/(3.1*PX),apart),look=lerp(lerp(1.02,1.3,push),1.42,apart);
      const lead=cans.findIndex(c=>c.shown),hero3d=cans[lead];
      camera.position.set(0,look*size3d+lerp(1.08*fit,.3,push),DISTANCE);camera.lookAt(0,look*size3d,0);
      camera.setViewOffset(w,h,w/2-lerp(wide.x,w/2,push),h/2-lerp(wide.y,lerp(h*.5,h*(phone?.32:.52),apart),push),w,el.clientHeight);
      hero.style.setProperty('--mx',String(yaw.get()/TILT));hero.style.setProperty('--my',String(pitch.get()/TILT));
      rig.scale.setScalar(size3d);rig.rotation.set(pitch.get(),yaw.get(),0);
      key.position.set(-2.6+yaw.get()*9,5.6,5.2-pitch.get()*5);
      cans.forEach((can,i)=>{
        if(can.at.distanceTo(can.slot)>.003){can.at.lerp(can.slot,ease);busy=true}else can.at.copy(can.slot);
        toward(can.skin.uniforms.uPaint.value,can.paint);toward(can.skin.uniforms.uInk.value,can.ink);
        const t=can.open.get();
        for(const body of can.bodies){
          body.visible=t>.01&&(i===lead||push<.98);
          const side=i===lead?0:hero3d&&can.slot.x<hero3d.slot.x?-1:1;
          // Folded: lying flat in a pile, one depth plane per can. Open: standing in its slot.
          body.position.set(i===lead?can.at.x*t*(1-push):can.at.x*t+side*push*4,can.at.y*t+(1-t)*(.2+i*.16),THREE.MathUtils.lerp(.9-i*.3,can.at.z,t));
          body.rotation.set((1-t)*-1.45,can.turn.get()-can.at.x*.13*(1-push)+(1-t)*.9+(i===lead?push*Math.PI*2:0),0,'XYZ');
          body.scale.setScalar(CAN_SCALE*THREE.MathUtils.clamp(t*2.5,.001,1));
        }
      });
      cans.forEach((can,i)=>{can.skin.uniforms.uCap.value=i===lead?apart*.88:0}); // past .9 the cap disappears
      valve.visible=sheet.mesh.visible=!!hero3d&&apart>.01;
      if(hero3d&&valve.visible){
        const body=hero3d.bodies[0];if(valve.parent!==body)body.add(valve,sheet.mesh);
        nozzle.position.y=apart*.022;sheet.mesh.position.set(apart*.058,.103,apart*.03);sheet.mesh.rotation.y=apart*.3;
        sheet.print(latest.current[lead]);
      }
      placeParts(hero3d,apart);
      rims.forEach(({light,shaft},i)=>{toward(light.color,lamp[i]);(shaft.material as THREE.ShaderMaterial).uniforms.tint.value.copy(light.color)});
      if(!busy&&quality<1&&!moving()){quality=1;size()}
      renderer.render(scene,camera);
      if(busy)wake();else if(!frame)last=0;
    };
    const spot3d=new THREE.Vector3(),parts=[...hero.querySelectorAll<HTMLElement>('.part')];
    /** Points each caption at its part of the can. */
    const placeParts=(can:Can|undefined,apart:number)=>{
      if(!can||apart<.01)return;
      rig.updateMatrixWorld();camera.updateMatrixWorld();
      [[-.033,.205+apart*.079,0],[.009,.186+apart*.022,0],[apart*.058+.026,.103,apart*.03+.02],[-.033,.06,0]].forEach(([x,y,z],i)=>{
        // Measured on the can without its own turn, so the captions hold still.
        spot3d.set(x,y,z).multiplyScalar(CAN_SCALE);spot3d.add(can.bodies[0].position);rig.localToWorld(spot3d).project(camera);
        parts[i]?.style.setProperty('--x',`${(spot3d.x+1)/2*w}px`);parts[i]?.style.setProperty('--y',`${(1-spot3d.y)/2*el.clientHeight}px`);
      });
    };
    const moving=()=>pitch.isAnimating()||yaw.isAnimating()||cans.some(c=>c.open.isAnimating()||c.turn.isAnimating());
    const wake=()=>{if(!frame&&visible&&!gone)frame=requestAnimationFrame(draw)};
    pitch.on('change',wake);yaw.on('change',wake);

    const size=()=>{renderer.setPixelRatio(Math.min(devicePixelRatio,2)*quality);renderer.setSize(el.clientWidth,el.clientHeight,false)};
    // Centres the cans in the space the headline and controls leave free.
    const frameUp=()=>{
      w=el.clientWidth;h=el.parentElement!.offsetHeight; // the canvas is taller: it carries on below the scene, behind Safari's toolbar
      // Offsets rather than client rects: those would include the scroll camera's own transforms.
      const box=(q:string)=>{const at=hero.querySelector<HTMLElement>(q)!;let top=0,left=0;for(let n:HTMLElement|null=at;n&&n!==hero;n=n.offsetParent as HTMLElement|null){top+=n.offsetTop;left+=n.offsetLeft}return {top,right:left+at.offsetWidth,height:at.offsetHeight}};
      const roomy=w>1000||w/h>1.15,title=box('h1'),left=roomy?box('.hero-copy p').right+44:16,right=w-(roomy?32:16),top=title.top+title.height*(roomy?.6:.74),bottom=roomy?box('.hero-foot').top:box('.hero-copy').top-8;
      const slots=latest.current.map((_,i)=>canSlot(i,latest.current.length)),span=Math.max(...slots.map(s=>Math.abs(s.x)))*2+1;
      fitGoal=Math.max(.2,Math.min(1.35,(right-left)/(span*PX),(bottom-top)/(2.75*PX)));
      if(!cans.length)fit=fitGoal;
      camera.fov=2*Math.atan(h/2/PERSPECTIVE)*180/Math.PI;camera.aspect=w/h;camera.near=1;camera.far=30;
      wide={x:(left+right)/2,y:(top+bottom)/2};
    };
    const resize=()=>{size();frameUp();wake()};
    const pointer=(e:PointerEvent)=>{
      if(still||!visible||e.pointerType==='touch')return;
      const spring={type:'spring',stiffness:90,damping:18} as const;
      animate(yaw,THREE.MathUtils.clamp((e.clientX/innerWidth*2-1)*TILT,-TILT,TILT),spring);
      animate(pitch,THREE.MathUtils.clamp((e.clientY/innerHeight*2-1)*TILT*.6,-TILT,TILT),spring);
    };

    const apply=(next:Swatch[],mount=false)=>{
      latest.current=next;frameUp();
      lamp[0].set(next[0].hex);lamp[1].set(next[1].hex);
      cans.forEach((can,i)=>{
        const s=next[i],show=!!s&&i!==away.current;
        if(s){
          const {x,z}=canSlot(i,next.length);can.slot.set(x,0,z);
          if(!can.shown)can.at.copy(can.slot);
          can.paint.set(s.hex);can.ink.set(inkOn(s.hex));
          const label=s.role+s.hex;
          if(can.hex!==label){
            can.hex=label;
            // The new label is printed while the can faces away.
            if(mount||still||!can.shown)can.skin.print(s);
            else{setTimeout(()=>{if(!gone&&can.hex===label){can.skin.print(s);wake()}},260+i*45);animate(can.turn,++can.turns*Math.PI*2,{type:'spring',stiffness:70,damping:15,delay:i*.045})}
          }
        }
        if(show!==can.shown){can.shown=show;if(still)can.open.set(+show);else animate(can.open,+show,show?{type:'spring',stiffness:120,damping:15,delay:i*.07}:{duration:.3,ease:'easeIn'})}
      });
      wake();
    };

    const sizes=new ResizeObserver(resize);sizes.observe(el);
    const seen=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)wake()});seen.observe(hero.closest('.hero-track')!.querySelector('.hero-marker')!); // the hero itself is pinned, so it never leaves
    addEventListener('pointermove',pointer,{passive:true});addEventListener('scroll',wake,{passive:true});
    // The browser can take the graphics card away. three.js rebuilds its state when it comes back; until then the lighting behind shows.
    const lost=(e:Event)=>{e.preventDefault();delete el.dataset.ready},restored=()=>{if(update.current)el.dataset.ready='';wake()};
    el.addEventListener('webglcontextlost',lost);el.addEventListener('webglcontextrestored',restored);
    const ray=new THREE.Raycaster(),spot=new THREE.Vector2();
    const canAt=(e:PointerEvent|MouseEvent)=>{
      const r=el.getBoundingClientRect();spot.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(spot,camera);
      const hit=ray.intersectObjects(cans.filter(c=>c.shown).map(c=>c.bodies[0]))[0]?.object.parent;
      return cans.findIndex(c=>c.bodies[0]===hit);
    };
    const hover=(e:PointerEvent)=>{const over=e.type==='pointerleave'?-1:canAt(e);el.style.cursor=over<0?'':'pointer';cans.forEach((c,i)=>{c.slot.y=i===over?.14:0});wake()};
    const press=(e:MouseEvent)=>{const i=canAt(e);if(i>=0)take.current(i,e.clientX,e.clientY)};
    el.addEventListener('pointermove',hover);el.addEventListener('pointerleave',hover);el.addEventListener('click',press);
    let model:Awaited<ReturnType<typeof loadCan>>|undefined;
    loadCan().then(async loaded=>{
      if(gone)return loaded.dispose();
      model=loaded;const {source,textures}=loaded;
      for(let i=0;i<MAX;i++){
        const skin=paintable(source),open=motionValue(0),turn=motionValue(0);open.on('change',wake);turn.on('change',wake);
        const bodies=[rig,mirror].map(parent=>{const g=new THREE.Group(),m=new THREE.Mesh(loaded.geometry,parent===rig?skin.material:skin.reflection);if(parent===mirror)m.renderOrder=-1;m.castShadow=parent===rig;m.receiveShadow=parent===rig;g.add(m);g.visible=false;parent.add(g);return g});
        cans.push({open,turn,turns:0,hex:'',paint:new THREE.Color(),ink:new THREE.Color(),slot:new THREE.Vector3(),at:new THREE.Vector3(),shown:false,skin,bodies});
      }
      // Compile and upload first, or the opening frames of the unfold are lost to it.
      frameUp();for(const t of textures)renderer.initTexture(t);
      await renderer.compileAsync(scene,camera);
      if(gone)return;
      update.current=apply;apply(latest.current,true);
      cans.forEach(c=>{c.skin.uniforms.uPaint.value.copy(c.paint);c.skin.uniforms.uInk.value.copy(c.ink)});rims.forEach(({light},i)=>light.color.copy(lamp[i]));
      el.dataset.ready='';
    }).catch(e=>console.error('The hero model could not be loaded.',e));

    return()=>{
      gone=true;cancelAnimationFrame(frame);update.current=null;sizes.disconnect();seen.disconnect();removeEventListener('pointermove',pointer);removeEventListener('scroll',wake);el.removeEventListener('webglcontextlost',lost);el.removeEventListener('webglcontextrestored',restored);
      sheet.dispose();valve.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose()}});
      for(const v of [pitch,yaw,...cans.flatMap(c=>[c.open,c.turn])])v.destroy();
      cans.forEach(c=>c.skin.dispose());
      model?.dispose();el.removeEventListener('pointermove',hover);el.removeEventListener('pointerleave',hover);el.removeEventListener('click',press);
      rims.forEach(({shaft})=>{shaft.geometry.dispose();(shaft.material as THREE.Material).dispose()});
      floor.geometry.dispose();floor.material.dispose();fadeMap.dispose();room.dispose();renderer.dispose();
    };
  },[still]);
  // A string key, because the palette array is rebuilt on every App render.
  const key=palette.map(s=>s.role+s.hex).join();
  useEffect(()=>{latest.current=palette;away.current=held;take.current=onTake;update.current?.(palette)},[key,held]);
  return <canvas className="stage" ref={canvas} aria-hidden="true"/>;
}

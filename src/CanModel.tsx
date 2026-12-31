import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { CAN_SCALE, loadCan, paintable, studioLight } from './can';
import { inkOn, type Swatch } from './colorEngine';

export type Pose={held:number;lean:number;spraying:boolean;still:boolean;seconds:number};
export type Draw=(pose:Pose)=>boolean;
/** Canvas size, and where the nozzle sits in it, in CSS pixels. */
export const BOX=320,NOZZLE={x:132,y:104};

/** One can in its own small canvas. The spray tool moves that canvas around the window and calls `draw`. */
export default function CanModel({swatch,draw,wake}:{swatch:Swatch;draw:MutableRefObject<Draw|null>;wake:()=>void}){
  const canvas=useRef<HTMLCanvasElement>(null),latest=useRef(swatch),change=useRef<(()=>void)|null>(null);
  useEffect(()=>{
    let renderer:THREE.WebGLRenderer,gone=false,free=()=>{};
    try{renderer=new THREE.WebGLRenderer({canvas:canvas.current!,alpha:true,antialias:true})}catch{return} // the button's icon stands in
    renderer.toneMapping=THREE.NeutralToneMapping;renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(BOX,BOX,false);
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(2*Math.atan(BOX/2/1200)*180/Math.PI,1,1,20),room=studioLight(renderer);
    const px=1200/7;camera.position.z=7;scene.environment=room.texture;scene.environmentIntensity=.8;
    const key=new THREE.DirectionalLight('#fff4e6',2.4);key.position.set(-3,4,5);scene.add(key);
    loadCan().then(async loaded=>{
      if(gone)return loaded.dispose();
      const skin=paintable(loaded.source),pivot=new THREE.Group(),can=new THREE.Group(),plastic=new THREE.MeshStandardMaterial({color:'#e9e9e6',roughness:.45});
      // The model has nothing under its cap, so the valve is added here.
      const cone=new THREE.CylinderGeometry(.011,.0317,.014,40),nozzle=new THREE.CylinderGeometry(.0075,.0085,.016,28);cone.translate(0,.174,0);nozzle.translate(0,.186,0);
      can.add(new THREE.Mesh(loaded.geometry,skin.material),new THREE.Mesh(cone,new THREE.MeshStandardMaterial({color:'#9a9da3',metalness:.9,roughness:.35})),new THREE.Mesh(nozzle,plastic));
      const scale=CAN_SCALE*.66;can.scale.setScalar(scale);can.position.y=-.188*scale;
      pivot.position.set((NOZZLE.x-BOX/2)/px,(BOX/2-NOZZLE.y)/px,0);pivot.add(can);scene.add(pivot);
      const paint=new THREE.Color(),ink=new THREE.Color();
      change.current=()=>{const s=latest.current;paint.set(s.hex);ink.set(inkOn(s.hex));skin.print(s);wake()};
      change.current();skin.uniforms.uPaint.value.copy(paint);skin.uniforms.uInk.value.copy(ink);
      free=()=>{skin.dispose();can.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose()}});loaded.dispose()};
      await renderer.compileAsync(scene,camera); // off the main thread where the browser can
      if(gone)return;
      draw.current=({held,lean,spraying,still,seconds})=>{
        const ease=still?1:1-Math.exp(-seconds*9),{uPaint,uInk,uCap}=skin.uniforms;
        uPaint.value.lerp(paint,ease);uInk.value.lerp(ink,ease);
        const moving=Math.abs(held-uCap.value)>.004||Math.abs(uPaint.value.r-paint.r)+Math.abs(uPaint.value.g-paint.g)+Math.abs(uPaint.value.b-paint.b)>.004;
        uCap.value=moving?uCap.value+(held-uCap.value)*ease:held;
        const shake=spraying&&!still?(Math.random()-.5)*.02:0;
        pivot.rotation.z=THREE.MathUtils.clamp(lean,-.5,.5)-held*.12+shake;
        // Docked, it turns as the page scrolls.
        can.rotation.y=(1-held)*(still?0:scrollY*.004)-held*.25;
        renderer.render(scene,camera);
        return moving;
      };
      canvas.current!.dataset.ready='';wake();
    }).catch(e=>console.error('The spray can could not be loaded.',e));
    return()=>{gone=true;draw.current=change.current=null;free();room.dispose();renderer.dispose()};
  },[draw,wake]);
  useEffect(()=>{latest.current=swatch;change.current?.()},[swatch.hex,swatch.role]);
  return <canvas className="can-model" ref={canvas}/>;
}

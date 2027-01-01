import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Swatch } from './colorEngine';
import canUrl from './models/spray-can.glb?url';

export const CAN_SCALE=9.6; // the model is in metres; this makes a can 2.2 units tall

/** Loads the can and the label font. Each renderer needs its own copy, and frees it with `dispose`. */
export async function loadCan(){
  const [gltf]=await Promise.all([new GLTFLoader().loadAsync(canUrl),document.fonts.load("700 92px 'Instrument Sans'")]);
  let mesh!:THREE.Mesh;gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh)mesh=o});
  const source=mesh.material as THREE.MeshStandardMaterial,textures=[source.map,source.normalMap,source.roughnessMap].filter(t=>t!==null);
  source.map!.anisotropy=8;
  return {geometry:mesh.geometry,source,textures,dispose:()=>{mesh.geometry.dispose();for(const t of textures)t.dispose();source.dispose()}};
}

/** Paints the cap, the label's colour bands and its logo box, and leaves the photographed wear alone. */
export function paintable(source:THREE.MeshStandardMaterial){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=400;
  const label=new THREE.CanvasTexture(canvas);label.flipY=false;label.anisotropy=8;
  const uniforms={uPaint:{value:new THREE.Color()},uInk:{value:new THREE.Color()},uLabel:{value:label},uCap:{value:0}};
  const patch=(shader:THREE.WebGLProgramParametersWithUniforms)=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float vHeight,vCap;uniform float uCap;').replace('#include <begin_vertex>','#include <begin_vertex>\nvHeight=position.y;vCap=step(.168,position.y);transformed.y+=vCap*uCap*.09;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vHeight,vCap;uniform vec3 uPaint,uInk;uniform sampler2D uLabel;uniform float uCap;').replace('#include <map_fragment>',`#include <map_fragment>
      if(uCap>.02&&vCap>.001&&(vCap<.999||uCap>.9))discard; // the cap comes away from the body, lifts, then goes
      vec3 raw=diffuseColor.rgb;
      float high=max(raw.r,max(raw.g,raw.b)),low=min(raw.r,min(raw.g,raw.b)),body=step(vHeight,.1695);
      float band=smoothstep(.03,.12,high-low)*step(.69,vMapUv.y)*body;
      diffuseColor.rgb=mix(raw,mix(uPaint*.45,mix(uPaint,vec3(1.),.12),clamp(sqrt(dot(raw,vec3(.21,.72,.07)))*1.7,0.,1.)),band);
      diffuseColor.rgb=mix(uPaint,diffuseColor.rgb,body);
      vec2 box=(vMapUv-vec2(.284,.571))/vec2(.213,.166);
      if(body>.5&&box.x>0.&&box.x<1.&&box.y>0.&&box.y<1.)diffuseColor.rgb=mix(uPaint,uInk,texture2D(uLabel,box).a);
      #ifdef REFLECTION
      diffuseColor.a*=1.-smoothstep(0.,.1,vHeight);
      #endif`);
  };
  const material=source.clone(),reflection=source.clone();
  reflection.defines={...reflection.defines,REFLECTION:''};reflection.transparent=true;
  material.onBeforeCompile=reflection.onBeforeCompile=patch;
  const print=(s:Swatch)=>{
    const c=canvas.getContext('2d')!;c.clearRect(0,0,512,400);c.textAlign='center';
    c.font="700 92px 'Instrument Sans'";c.fillText(s.role,256,150,450);
    c.font="600 78px 'Instrument Sans'";c.fillText(s.hex,256,265,450);
    c.font="500 40px 'Instrument Sans'";c.fillText('Chromatic 38',256,345,450);
    label.needsUpdate=true;
  };
  return {material,reflection,uniforms,print,dispose:()=>{material.dispose();reflection.dispose();label.dispose()}};
}

/** Softboxes that exist only to be reflected in the metal and plastic. */
export function studioLight(renderer:THREE.WebGLRenderer){
  const room=new THREE.Scene(),pmrem=new THREE.PMREMGenerator(renderer);
  const panel=(x:number,y:number,z:number,w:number,h:number,power:number)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color().setScalar(power),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m)};
  panel(-5,2,3,1.6,7,9);panel(5.5,2,1.5,.8,7,12);panel(0,6,1,6,3,3);panel(0,1,8,9,5,.5);
  const map=pmrem.fromScene(room,.02);
  room.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose()}});pmrem.dispose();
  return map;
}

/** The dome and nozzle. The model has nothing under its cap, so they are added. In metres, like the model. */
export function makeValve(){
  const dome=new THREE.CylinderGeometry(.011,.0317,.014,40),tip=new THREE.CylinderGeometry(.0075,.0085,.016,28);dome.translate(0,.174,0);tip.translate(0,.186,0);
  const nozzle=new THREE.Mesh(tip,new THREE.MeshStandardMaterial({color:'#e9e9e6',roughness:.45})),valve=new THREE.Group();
  valve.add(new THREE.Mesh(dome,new THREE.MeshStandardMaterial({color:'#9a9da3',metalness:.9,roughness:.35})),nozzle);
  return {valve,nozzle};
}

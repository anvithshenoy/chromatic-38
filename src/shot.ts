/** How far the page scrolls, in pixels, while the hero's camera moves and before the page slides over it. 0 when there is no camera move: on short windows and with reduced motion. */
export function shotLength(){
  const track=document.querySelector<HTMLElement>('.hero-track'),hero=document.querySelector<HTMLElement>('.hero-scene'); // the scene, as .hero itself is taller than the screen
  return track&&hero?Math.max(0,track.offsetHeight-hero.offsetHeight*2):0; // not innerHeight: Safari's toolbar changes that mid-scroll
}
/** 0 before `from`, 1 after `to`, easing in between. */
export const ramp=(value:number,from:number,to:number)=>{const t=Math.min(1,Math.max(0,(value-from)/(to-from)));return t*t*(3-2*t)};

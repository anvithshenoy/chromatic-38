let audio:AudioContext|undefined,gain:GainNode|undefined;
/** Hiss while spraying. The sound is made here, so there is nothing to download. */
export function hiss(on:boolean){
  if(on&&!audio){
    audio=new AudioContext();gain=audio.createGain();gain.gain.value=0;
    const noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const source=audio.createBufferSource(),band=audio.createBiquadFilter();source.buffer=noise;source.loop=true;band.type='bandpass';band.frequency.value=5200;band.Q.value=.6;
    source.connect(band).connect(gain).connect(audio.destination);source.start();
  }
  if(audio&&gain){void audio.resume();gain.gain.setTargetAtTime(on?.09:0,audio.currentTime,.03)}
}
/** The ball in the can. */
export function rattle(){
  hiss(false);audio??=(hiss(true),hiss(false),audio);
  for(let i=0;i<6;i++){
    const t=audio!.currentTime+i*.075+Math.random()*.02,osc=audio!.createOscillator(),g=audio!.createGain();
    osc.type='triangle';osc.frequency.value=1500+Math.random()*900;g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.001,t+.045);
    osc.connect(g).connect(audio!.destination);osc.start(t);osc.stop(t+.05);
  }
}

const count=(n:number,unit:string)=>`${n} ${unit}${n===1?'':'s'}`;
/** Seconds in words: 9 seconds, 2 mins, 2 mins 2 seconds. */
export function duration(seconds:number){
  const all=Math.max(0,Math.round(seconds)),mins=Math.floor(all/60),rest=all%60;
  return [mins&&count(mins,'min'),(rest||!mins)&&count(rest,'second')].filter(Boolean).join(' ');
}

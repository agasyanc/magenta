// Ignore RGB stored behind transparent pixels. Count a pixel once per mismatch.
export function difference(a,b) {
  let changed=0,alpha=0
  for(let i=0;i<a.length;i+=4){
    const u=a[i+3],v=b[i+3]
    let delta=Math.abs(u-v)
    if(delta>8) alpha++
    for(let j=i;j<i+3;j++) delta=Math.max(delta,Math.abs(a[j]*u-b[j]*v)/255)
    if(delta>8) changed++
  }
  const percent=n=>Math.round(n*10000/(a.length/4))/100
  return {changedPct:percent(changed),alphaPct:percent(alpha)}
}

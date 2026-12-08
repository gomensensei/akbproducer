// Coordinates are in the head drawing's space, with the chin at (0, 0).
// Rotate the surface about the horizontal axis at the nape. The long ends
// of the hair hang below the pivot and follow the movement more loosely.
export function pitchY(y, depth, degrees) {
  if (!degrees) return y;
  const angle=degrees*Math.PI/180;
  return -18+(y+18)*Math.cos(angle)+depth*Math.sin(angle);
}

function surfaceY(x,y,pitch) {
  const dome=1-(x/111)**2-((y+105)/116)**2;
  const depth=9+51*Math.sqrt(Math.max(0,dome));
  const follow=Math.max(0,Math.min(1,(32-y)/32));
  return y+follow*(pitchY(y,depth,pitch)-y);
}

let activeHead;
const cache=new Map();
export function pitchedHead(head,pitch) {
  if (!pitch) return head;
  if (activeHead!==head) {cache.clear();activeHead=head;}
  if (cache.has(pitch)) return cache.get(pitch);
  // The head builder emits absolute M, L and Q coordinates for every contour.
  const project=d=>d.replace(/(-?[\d.]+),(-?[\d.]+)/g,(_,x,y)=>x+','+surfaceY(+x,+y,pitch).toFixed(1));
  const planes=items=>items.map(([fill,d])=>[fill,project(d)]);
  const result={...head,face:project(head.face),silhouette:project(head.silhouette),
    fringe:project(head.fringe),front:project(head.front),planes:planes(head.planes),frontPlanes:planes(head.frontPlanes)};
  cache.set(pitch,result);
  return result;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../made3d.module.js';
import { restoreProjectSceneData } from '../editor/project/serializer/sceneGraph.js';
import { createBlankProjectSceneData } from '../editor/project/serializer/templates.js';
import { evaluateSceneConstraints } from '../src/modules/rigging.js';

// Arrastres aleatorios (B y los dos RINT2) sobre la escena de ejemplo "19. Doble RINT2"
async function load(){
 const s=new Scene();
 const store={userObjects:[],spinObjects:new Set(),selectedList:[],selected:null,clips:[],animClips:[]};
 const err=console.warn;console.warn=()=>{};
 try{ await restoreProjectSceneData(createBlankProjectSceneData('hydraulic'),{viewport:{scene:s},sceneStore:store,markUserNode:()=>{}}); }catch(e){if(process.env.DBG)console.log(e.message)}
 console.warn=err;return s;
}

test('arrastrar y soltar el doble RINT2 de ejemplo no produce saltos', async () => {
const W=n=>{n.updateMatrixWorld(true);const e=n.matrixWorld.elements;return [e[12],e[13],e[14]]};
const d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const f=v=>v.map(x=>+x.toFixed(2));
let seed=1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const out={release:[],drag:[]};let ops=0;
for(let t=1;t<=90;t++){
 seed=t*7919;const s=await load();let b,a,w=[];
 s.traverse(o=>{for(const c of o.userData?.constraints||[])if(c.rigId==='tpl_hyd_multi_dbl_rint2'&&c.type==='waypoint'){w.push(o);b=c.anchorB;a=w.length===1?c.target:a}});
 let sel=b;const ev=(drag,axis)=>evaluateSceneConstraints(s,{selected:sel,selectedList:[sel],gizmoDragging:drag,gizmoDragAxis:axis});
 ev(false,null);ev(false,null);const log=[];
 const segs=()=>{const p=[a,...w,b].map(W);return f([d3(p[0],p[1]),d3(p[1],p[2]),d3(p[2],p[3])])};
 for(let op=0;op<7;op++){
  sel=[b,w[1],w[1],w[0]][Math.floor(rnd()*4)];const nm=sel===b?'B':'W'+(w.indexOf(sel)+1);const k=['x','y','y','p','xy'][Math.floor(rnd()*5)];
  let dir;if(k==='x')dir=[1,0,0];else if(k==='y')dir=[0,1,0];else if(k==='p'){const p=W(b),q=W(w[1]);const l=d3(p,q)>.02?d3(p,q):0;const q2=l?q:W(w[0]);dir=p.map((v,i)=>(v-q2[i])/d3(p,q2))}else{const g=rnd()*6.28;dir=[Math.cos(g),Math.sin(g),0]}
  const total=(rnd()<.5?-1:1)*(rnd()<.4?.35:.3+rnd()*2.2);const st=[sel.position.x,sel.position.y,sel.position.z];
  const steps=Math.max(1,Math.ceil(Math.abs(total)/.05));ops++;log.push(nm+':'+k+total.toFixed(2));let bad=null;
  for(let i=1;i<=steps;i++){const before=W(sel);const bb=W(b);sel.position.set(...st.map((v,j)=>v+dir[j]*total*i/steps));const ax=k==='xy'?null:dir;ev(true,ax);ev(true,ax);const j=Math.max(d3(before,W(sel)),d3(bb,W(b)));if(j>.25&&!bad)bad={t,op,j:+j.toFixed(2),during:1}}
  const pre=[W(b),segs()];ev(false,null);ev(false,null);ev(false,null);const post=[W(b),segs()];
  const rj=Math.max(d3(pre[0],post[0]),...pre[1].map((v,i)=>Math.abs(v-post[1][i])));
  if(rj>.08){out.release.push({t,op,rj:+rj.toFixed(2),pre:[f(pre[0]),pre[1]],post:[f(post[0]),post[1]],log:log.join(' ')});break}
  if(bad){out.drag.push({...bad,log:log.join(' ')});break}
 }
}
assert.deepEqual([...out.drag, ...out.release], []);
});

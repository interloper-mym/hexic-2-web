// find every function, its blocks and its jump tables
const fs=require('fs');const{dec}=require('./dec.js');
const B=0x92000000,d=fs.readFileSync(__dirname+'/../re/hexic2.pe'),W=a=>d.readUInt32BE(a-B);
const pd=JSON.parse(fs.readFileSync(__dirname+'/../re/pdata.json'));
const LO=0x9208e000,HI=0x925890d4,TEXTEND=0x9252fd3c;const inText=a=>a>=LO&&a<HI&&!(a&3);
const s16=x=>x<<16>>16;
const tgt=(pc,w)=>{const op=w>>>26;if(op===18)return((w&2?0:pc)+((w&0x3fffffc)<<6>>6))>>>0;return((w&2?0:pc)+s16(w&0xfffc))>>>0};
const F=new Map;for(const[a,l]of pd)F.set(a,{a,e:a+l,pd:1});
const isF=a=>F.has(a);
// ---- import thunks
const xe=fs.readFileSync(__dirname+'/../x/default.xex');const IMP=new Map;{let s=0x1850,nl=xe.readUInt32BE(s+4),o=s+12+nl;for(const lib of['xam','krnl']){const ls=xe.readUInt32BE(o),c=xe.readUInt16BE(o+0x26);for(let i=0;i<c;i++){const a=xe.readUInt32BE(o+0x28+4*i),v=W(a);if(v>>>24===1)IMP.set(a,{lib,ord:v&0xffff,thunk:1});else IMP.set(a,{lib,ord:v&0xffff,thunk:0})}o+=ls}}
for(const[a,i]of IMP)if(i.thunk)F.set(a,{a,e:a+16,imp:i});
// ---- gaps hold leaf functions: walk them in order
function leafEnd(a,lim){let far=a;for(let p=a;p<lim;p+=4){const w=W(p),op=w>>>26,m=dec(w);if(!m&&w!==0)return p;if(w===0&&p>=far)return p;
  if(op===16){const t=tgt(p,w);if(!(w&1)&&t>p&&t<lim)far=Math.max(far,t)}
  if(op===18&&!(w&1)){const t=tgt(p,w);if(t>p&&t<lim&&t-a<0x2000&&!isF(t))far=Math.max(far,t);if(p>=far)return p+4}
  if(op===19){const x=w>>>1&0x3ff,al=(w>>>21&20)===20;if((x===16||x===528)&&al&&!(w&1)){const T=x===528&&table(p,a,lim);if(T)for(const t of T)far=Math.max(far,t);if(p>=far)return p+4}}}
 return lim}
// ---- jump tables: recognise the compiler's three shapes
function table(pc,fa,fe){const R={};let cnt=null;const st=Math.max(fa,pc-4*40);let found=null;
 for(let p=st;p<pc;p+=4){const w=W(p),m=dec(w),D=w>>>21&31,A=w>>>16&31,Bb=w>>>11&31,im=s16(w&0xffff);
  if(m==='addis'&&A===0)R[D]={c:(w&0xffff)<<16>>>0};else if(m==='addi'&&R[A]&&R[A].c!==undefined&&A)R[D]={c:(R[A].c+im)>>>0};
  else if(m==='ori'&&R[D]&&R[D].c!==undefined&&D!==A)R[A]={c:R[D].c|(w&0xffff)};
  else if((m==='lwzx'||m==='lbzx'||m==='lhzx')){const x=R[A]&&R[A].c!==undefined?A:R[Bb]&&R[Bb].c!==undefined?Bb:-1;R[D]=x>=0?{tab:R[x].c,sz:m==='lwzx'?4:m==='lbzx'?1:2,sh:0}:null}
  else if(m==='rlwinm'&&R[D]&&R[D].tab&&(w>>>6&31)===0)R[A]={...R[D],sh:w>>>11&31};
  else if(m==='add'){const a=R[A],b=R[Bb];if(a&&b&&a.c!==undefined&&b.tab)R[D]={...b,base:a.c};else if(a&&b&&b.c!==undefined&&a.tab)R[D]={...a,base:b.c};else R[D]=null}
  else if(m==='mtspr'&&(w>>>16&31)===9){found=R[D]}
  else if(m==='cmpli'){cnt={n:w&0xffff,p}}
  else if(m==='bc'||m==='or'||m==='mr'){if(m==='or')R[A]=null}
  else if(m&&!m.startsWith('st')&&!m.startsWith('cmp')&&m!=='b'&&m!=='twi'){R[D]=null;if(m[0]==='r'||m==='and'||m==='andi.')R[A]=null}}
 if(!found||!found.tab)return null;const T=[];const n=cnt?cnt.n+1:1024;
 for(let i=0;i<n;i++){const o=found.tab-B+i*found.sz;let v=found.sz===4?d.readUInt32BE(o):found.sz===1?d[o]:d.readUInt16BE(o);if(found.base!==undefined)v=(found.base+(v<<found.sh))>>>0;if(v<fa||v>=fe||v&3){if(cnt)return null;break}T.push(v)}
 return T.length?[...new Set(T)]:null}
{const st=[...F.keys()].sort((a,b)=>a-b);let p=LO,q=[];for(const s of[...st,HI]){let a=p;while(a<s){while(a<s&&(W(a)===0||W(a)===0x60000000))a+=4;if(a>=s)break;const e=leafEnd(a,s);if(e<=a){a+=4;continue}q.push([a,e]);a=e}p=Math.max(p,F.get(s)?.e||p)}for(const[a,e]of q)if(!F.has(a))F.set(a,{a,e,leaf:1})}
let sorted,starts;const resort=()=>{sorted=[...F.values()].filter(f=>!f.sub).sort((a,b)=>a.a-b.a);starts=sorted.map(f=>f.a)};resort();
const owner=a=>{let l=0,h=starts.length-1,r=-1;while(l<=h){const m=l+h>>1;if(starts[m]<=a){r=m;l=m+1}else h=m-1}return r>=0&&a<sorted[r].e?sorted[r]:null};
// ---- entries inside other functions (shared tails, register save helpers), found to a fixpoint
const miss=new Set;const add=(t,why)=>{if(F.has(t)||!inText(t))return false;const o=owner(t);if(!o){miss.add(t.toString(16)+why);return false}F.set(t,{a:t,e:o.e,sub:o.a});return true};
function scan(f){const T=[];for(let p=f.a;p<f.e;p+=4){const w=W(p),op=w>>>26;if(op===18||op===16){const t=tgt(p,w);if(w&1||t<f.a||t>=f.e)T.push(t)}
  else if(op===19&&(w>>>1&0x3ff)===528&&!(w&1)&&!f.imp){const t=table(p,f.a,f.e);if(t){(f.jt??={})[p]=t}else(f.ind??=[]).push(p)}}return T}
{let q=[...F.values()].filter(f=>!f.imp);while(q.length){const n=[];for(const f of q)for(const t of scan(f))if(add(t,':b'+f.a.toString(16)))n.push(F.get(t));q=n}}
// ---- code pointers kept in data or built with lis/addi
{const n=[];const P=t=>{if(t>=LO&&t<HI&&!(t&3)&&!F.has(t)){const o=owner(t);if(o&&W(t)!==0){const w=W(t-4);const end=(w>>>26===18&&!(w&1))||w===0x4e800020||w===0||w===0x4e800420;if(end&&add(t,':p'))n.push(F.get(t))}}};
 for(let o=0x600;o<0x8d400;o+=4)if(o<0x7a600)P(d.readUInt32BE(o));for(let o=0x58a000;o<0x5f0800;o+=4)P(d.readUInt32BE(o));
 for(const f of sorted){const h={};for(let p=f.a;p<f.e;p+=4){const w=W(p),D=w>>>21&31,A=w>>>16&31;if(w>>>26===15&&!A)h[D]=(w&0xffff)<<16>>>0;else if(w>>>26===14&&h[A])P((h[A]+s16(w&0xffff))>>>0)}}
 let q=n.slice();while(q.length){const m=[];for(const f of q)for(const t of scan(f))if(add(t,':b'+f.a.toString(16)))m.push(F.get(t));q=m}}
module.exports={F,IMP,W,d,B,tgt,dec,s16,LO,HI,TEXTEND};
if(require.main===module){const v=[...F.values()];console.log('funcs',v.length,'leaf',v.filter(f=>f.leaf).length,'sub',v.filter(f=>f.sub).length,'imports',v.filter(f=>f.imp).length,'jt',v.reduce((n,f)=>n+Object.keys(f.jt||{}).length,0),'ind',v.reduce((n,f)=>n+(f.ind||[]).length,0),'miss',miss.size,[...miss].slice(0,12).join(' '));
 console.log('ind',v.flatMap(f=>f.sub?[]:(f.ind||[]).map(x=>x.toString(16))).slice(0,60).join(' '));let u=0;for(const f of v)if(!f.sub&&!f.imp)for(let p=f.a;p<f.e;p+=4)if(!dec(W(p))&&W(p))u++;console.log('undecoded words',u)}

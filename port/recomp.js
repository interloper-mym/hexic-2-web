// Xbox 360 PowerPC -> WebAssembly static recompiler
const fs=require('fs'),path=require('path');const{F,IMP,W,d,B,tgt,dec,s16,LO,HI}=require('./funcs.js');
const HOOK=new Set(fs.existsSync(__dirname+'/hooks.json')?JSON.parse(fs.readFileSync(__dirname+'/hooks.json')).map(x=>parseInt(x,16)):[]);
// ---- guest memory is stored back to front: guest byte a lives at M-1-(a&MASK), so big-endian values load natively
const M=0x20000000,MASK=0x1fffffff,CTX=M,SCR=M+0x3f0000,PAGES=(M>>>16)+64;
const I32=0x7f,I64=0x7e,F32=0x7d,F64=0x7c,V=0x7b;
class Buf{constructor(n=256){this.b=new Uint8Array(n);this.n=0}
 g(k){if(this.n+k>this.b.length){const x=new Uint8Array(Math.max(this.b.length*2,this.n+k));x.set(this.b.subarray(0,this.n));this.b=x}}
 u8(...a){this.g(a.length);for(const x of a)this.b[this.n++]=x;return this}
 u(v){v>>>=0;this.g(5);while(v>127){this.b[this.n++]=v&127|128;v>>>=7}this.b[this.n++]=v;return this}
 s(v){this.g(10);if(typeof v==='bigint'){for(;;){const c=Number(v&127n);v>>=7n;if((v===0n&&!(c&64))||(v===-1n&&c&64)){this.b[this.n++]=c;return this}this.b[this.n++]=c|128}}v|=0;for(;;){const c=v&127;v>>=7;if((v===0&&!(c&64))||(v===-1&&c&64)){this.b[this.n++]=c;return this}this.b[this.n++]=c|128}}
 buf(o){this.g(o.n);this.b.set(o.b.subarray(0,o.n),this.n);this.n+=o.n;return this}
 str(s){const e=Buffer.from(s);this.u(e.length);this.g(e.length);this.b.set(e,this.n);this.n+=e.length;return this}
 out(){return this.b.subarray(0,this.n)}}
// ---- globals: r0-31 (i64) f0-31 (f64) v0-127 (v128) cr0-7 lr ctr ca ov so (i32) cur(i32) fpscr(i32) msr(i32)
const G={r:0,f:32,v:64,cr:192,lr:200,ctr:201,ca:202,ov:203,so:204,cur:205,fpscr:206,msr:207};const NG=208;
const gtype=g=>g<32?I64:g<64?F64:g<192?V:I32;
// ---- imports from JS
const jsImp=[];const impIx=new Map;const addImp=(mod,name,p,r)=>{const k=mod+'.'+name;if(!impIx.has(k)){impIx.set(k,jsImp.length);jsImp.push({mod,name,p,r})}return impIx.get(k)};
const P9=Array(9).fill(I32);
const BLOCK=new Set(['krnl.90','krnl.176','krnl.178','krnl.243','krnl.253','krnl.177','krnl.183','krnl.247','krnl.248','krnl.175','krnl.157']);// may suspend; refined below
const MF_=addImp('e','trap',[I32,I32],[]),TB=addImp('e','mftb',[],[F64]),EXP2=addImp('e','exp2',[F64],[F64]),LOG2=addImp('e','log2',[F64],[F64]),YIELD=addImp('e','yield',[],[]),MMIO=addImp('e','mmio',[I32,I32],[]);
const types=[],tix=new Map;const T=(p,r)=>{const k=p+'|'+r;if(!tix.has(k)){tix.set(k,types.length);types.push([p,r])}return tix.get(k)};
const T0=T([],[]);
// ---- function numbering
const list=[...F.values()].sort((a,b)=>a.a-b.a);
for(const f of list){if(f.imp)addImp('k',f.imp.lib+'.'+f.imp.ord,P9,[F64]);if(HOOK.has(f.a))addImp('k','hook.'+f.a.toString(16),P9,[F64])}
for(const i of jsImp)T(i.p,i.r);
const NI=jsImp.length;const helpers=[];const H=(name,p,r,loc,gen)=>{const ix=NI+helpers.length;helpers.push({name,p,r,loc,gen});return ix};
// v128 opcode helper
const vop=(b,n)=>{b.u8(0xfd);b.u(n)};
const VO={load:0,const:12,shuffle:13,swizzle:14,splat8:15,splat16:16,splat32:17,splat64:18,splatf32:19,ex8s:21,ex8u:22,rp8:23,ex16s:24,ex16u:25,rp16:26,ex32:27,rp32:28,ex64:29,rp64:30,exf32:31,rpf32:32,store:11};
// ---- helper functions
const H_SAVE=H('ctx_save',[],[],[],b=>{for(let g=0;g<NG;g++){if(g===G.cur)continue;b.u8(0x23).u(G.cur).u8(0x23).u(g);const t=gtype(g),o=g<32?g*8:g<64?g*8:g<192?512+(g-64)*16:512+2048+(g-192)*4;if(t===V){vop(b,VO.store);b.u(0).u(o)}else b.u8(t===I64?0x37:t===F64?0x39:0x36).u(0).u(o)}});
const H_REST=H('ctx_restore',[I32],[],[],b=>{b.u8(0x20).u(0).u8(0x24).u(G.cur);for(let g=0;g<NG;g++){if(g===G.cur)continue;b.u8(0x20).u(0);const t=gtype(g),o=g<32?g*8:g<64?g*8:g<192?512+(g-64)*16:512+2048+(g-192)*4;if(t===V){vop(b,VO.load);b.u(0).u(o)}else b.u8(t===I64?0x29:t===F64?0x2b:0x28).u(0).u(o);b.u8(0x24).u(g)}});
// variable lane shifts: fast path when every lane shifts by the same amount
function lanes(name,n,bits,uni,scalar){return H(name,[V,V],[V],[V,I32],b=>{const ex=n===16?VO.ex8u:n===8?VO.ex16u:VO.ex32,rp=n===16?VO.rp8:n===8?VO.rp16:VO.rp32,sp=n===16?15:n===8?16:17,eq=n===16?35:n===8?45:55,all=n===16?99:n===8?131:163;
  b.u8(0x20).u(1);vop(b,VO.const);{const m=Buffer.alloc(16);for(let i=0;i<16;i+=bits/8)m[i]=bits-1;b.u8(...m)}vop(b,78);b.u8(0x22).u(1).u8(0x20).u(1);vop(b,ex);b.u8(0).u8(0x22).u(3);vop(b,sp);vop(b,eq);vop(b,all);
  b.u8(0x04,V);uni(b);b.u8(0x05);for(let i=0;i<n;i++){b.u8(0x20).u(2);b.u8(0x20).u(0);vop(b,scalar.s?(n===16?VO.ex8s:n===8?VO.ex16s:VO.ex32):ex);b.u8(i).u8(0x20).u(1);vop(b,ex);b.u8(i);scalar.f(b);vop(b,rp);b.u8(i).u8(0x21).u(2)}b.u8(0x20).u(2).u8(0x0b)})}
const uniS=op=>b=>{b.u8(0x20).u(0).u8(0x20).u(3);vop(b,op)};
const uniR=(bits,l,r)=>b=>{b.u8(0x20).u(0).u8(0x20).u(3);vop(b,l);b.u8(0x20).u(0).u8(0x41).s(bits).u8(0x20).u(3).u8(0x6b);vop(b,r);vop(b,80)};
const SH={vslb:lanes('vslb',16,8,uniS(107),{f:b=>b.u8(0x74)}),vsrb:lanes('vsrb',16,8,uniS(109),{f:b=>b.u8(0x76)}),vsrab:lanes('vsrab',16,8,uniS(108),{s:1,f:b=>b.u8(0x75)}),
 vslh:lanes('vslh',8,16,uniS(139),{f:b=>b.u8(0x74)}),vsrh:lanes('vsrh',8,16,uniS(141),{f:b=>b.u8(0x76)}),vsrah:lanes('vsrah',8,16,uniS(140),{s:1,f:b=>b.u8(0x75)}),
 vslw:lanes('vslw',4,32,uniS(171),{f:b=>b.u8(0x74)}),vsrw:lanes('vsrw',4,32,uniS(173),{f:b=>b.u8(0x76)}),vsraw:lanes('vsraw',4,32,uniS(172),{s:1,f:b=>b.u8(0x75)}),
 vrlw:lanes('vrlw',4,32,uniR(32,171,173),{f:b=>b.u8(0x77)}),
 vrlh:lanes('vrlh',8,16,uniR(16,139,141),{f:b=>b.u8(0x21).u(3).u8(0x41).s(0x10001).u8(0x6c).u8(0x20).u(3).u8(0x74).u8(0x41).s(16).u8(0x76)})};
for(const f of list)f.ix=0;let next=NI+helpers.length;for(const f of list)f.ix=next++;
// ================= one function =================
const VD=w=>(w>>>21&31)|(w&0xc)<<3,VA_=w=>(w>>>16&31)|(w&0x20)|(w>>>4&0x40),VB=w=>(w>>>11&31)|(w&3)<<5;
const warn={};
function gen(f){
 const b=new Buf(4096),loc=[],lt=[];const local=t=>{const i=lt.length;lt.push(t);return i};
 if(f.imp||HOOK.has(f.a)&&!f.noHook){const nm=f.imp?f.imp.lib+'.'+f.imp.ord:'hook.'+f.a.toString(16);const c=local(I32),r=local(F64);
  b.u8(0x23).u(G.cur).u8(0x21).u(c);const blk=isBlock(nm);if(blk)b.u8(0x10).u(H_SAVE);for(let i=0;i<8;i++)b.u8(0x23).u(3+i).u8(0xa7);b.u8(0x23).u(1).u8(0xa7);b.u8(0x10).u(impIx.get('k.'+nm)).u8(0x21).u(r);
  if(blk)b.u8(0x20).u(c).u8(0x10).u(H_REST);b.u8(0x20).u(r);vop2(b,0xfc,6);b.u8(0x24).u(3);return fin()}
 // ---- blocks
 const lead=new Set([f.a]),inn=t=>t>=f.a&&t<f.e;
 for(let p=f.a;p<f.e;p+=4){const w=W(p),op=w>>>26;if(op===16||op===18){const t=tgt(p,w);if(!(w&1)&&inn(t))lead.add(t);if(!(w&1))lead.add(p+4);else if(inn(t)&&t===p+4)lead.add(t)}
  else if(op===19){const x=w>>>1&0x3ff;if(x===16||x===528){if(!(w&1))lead.add(p+4);if(f.jt&&f.jt[p])f.jt[p].forEach(t=>lead.add(t))}}}
 for(let p=f.a;p<f.e;p+=4){const w=W(p);if(w>>>26===18&&w&1&&tgt(p,w)===SETJMP)lead.add(p+4)}
 const L=[...lead].filter(inn).sort((a,b)=>a-b),bi=new Map(L.map((a,i)=>[a,i])),n=L.length,end=i=>i+1<n?L[i+1]:f.e;
 const SJ=[];for(let p=f.a;p<f.e;p+=4){const w=W(p);if(w>>>26===18&&w&1&&tgt(p,w)===SETJMP)SJ.push(p+4)}
 // reachability
 const succ=[];for(let i=0;i<n;i++){const p=end(i)-4,w=W(p),op=w>>>26,s=[];let ft=true;if(op===18&&!(w&1)){ft=false;const t=tgt(p,w);if(bi.has(t))s.push(bi.get(t))}else if(op===16&&!(w&1)){const t=tgt(p,w);if(bi.has(t))s.push(bi.get(t));if((w>>>21&20)===20)ft=false}else if(op===19&&!(w&1)){const x=w>>>1&0x3ff;if(x===16||x===528){if((w>>>21&20)===20)ft=false;if(f.jt&&f.jt[p])for(const t of f.jt[p])s.push(bi.get(t))}}if(ft&&i+1<n)s.push(i+1);succ.push(s)}
 const live=new Uint8Array(n);{const q=[0];live[0]=1;while(q.length)for(const s of succ[q.pop()])if(!live[s]){live[s]=1;q.push(s)}}
 // ---- condition register liveness (bit i = cr field i)
 const use=[],def=[],lo=new Uint8Array(n),li=new Uint8Array(n);
 const crUD=(w,m)=>{// returns [use,def]
  if(!m)return[0,0];if(m==='cmp'||m==='cmpl'||m==='cmpi'||m==='cmpli'||m==='fcmpu'||m==='fcmpo')return[0,1<<(w>>>23&7)];
  if(m==='bc'){return[(w>>>21&16)?0:1<<(w>>>18&7),0]}if(m==='bclr'||m==='bcctr')return[(w>>>21&16)?0:1<<(w>>>18&7),0];
  if(m==='mfcr')return[255,0];if(m==='mtcrf')return[0,mtc(w)];if(m==='mcrf')return[1<<(w>>>18&7),1<<(w>>>23&7)];
  if(m.startsWith('cr'))return[(1<<(w>>>18&7))|(1<<(w>>>13&7))|(1<<(w>>>23&7)),0];
  if(m==='stwcx'||m==='stdcx'||m==='addic.'||m==='andi.'||m==='andis.')return[0,1];
  if(m.startsWith('vcmp')&&(m.endsWith('~')?w&0x40:w&0x400))return[0,64];
  const op=w>>>26;if((op===31||op===20||op===21||op===23||op===30)&&w&1&&!NORC.has(m))return[0,1];if((op===63||op===59)&&w&1)return[0,2];return[0,0]};
 const EX=0b00011100;
 for(let i=0;i<n;i++){let u=0,k=0;for(let p=L[i];p<end(i);p+=4){const w=W(p),m=dec(w),op=w>>>26;let[a,x]=crUD(w,m);u|=a&~k;k|=x;if((op===18||op===16||(op===19&&((w>>>1&0x3ff)===16||(w>>>1&0x3ff)===528)))&&w&1){u|=EX&~k;k|=0xff&~EX}}use.push(u);def.push(k)}
 const exits=i=>{const p=end(i)-4,w=W(p),op=w>>>26;if(op===19&&!(w&1)){const x=w>>>1&0x3ff;if(x===16||x===528)return!(f.jt&&f.jt[p])||x===16}if((op===18||op===16)&&!(w&1)&&!inn(tgt(p,w)))return true;return i===n-1};
 for(let ch=true;ch;){ch=false;for(let i=n-1;i>=0;i--){let o=exits(i)?(f.a>=0x920fc000&&f.a<0x920ff800?255:EX):0;for(const s of succ[i])o|=li[s];const x=use[i]|(o&~def[i]);if(o!==lo[i]||x!==li[i]){lo[i]=o;li[i]=x;ch=true}}}
 // ---- register cache, per block
 const RL=new Map;let val=new Set,dirty=new Set;
 const rl=g=>{let l=RL.get(g);if(l===undefined){l=local(gtype(g));RL.set(g,l)}return l};
 const get=g=>{const l=rl(g);if(!val.has(g)){b.u8(0x23).u(g).u8(0x22).u(l);val.add(g)}else b.u8(0x20).u(l)};
 const set=g=>{b.u8(0x21).u(rl(g));val.add(g);dirty.add(g)};
 const flush=()=>{for(const g of dirty)b.u8(0x20).u(RL.get(g)).u8(0x24).u(g);dirty.clear()};
 const inval=()=>{val.clear()};
 const r=i=>get(i),R=i=>set(i),fr=i=>get(32+i),FR=i=>set(32+i),v=i=>get(64+i),VS=i=>set(64+i);
 const r32=i=>{r(i);b.u8(0xa7)};const x64=()=>b.u8(0xad),s64=()=>b.u8(0xac);const R32=i=>{x64();R(i)};
 const c32=k=>b.u8(0x41).s(k),c64=k=>b.u8(0x42).s(BigInt(k));
 const tmp={};const tl=(k,t)=>tmp[k]??=local(t);
 // address on the stack -> host address for a size-byte access
 const EA=(A,D,size)=>{b.u8(0x41).s((M-size)|0);if(A)r32(A);else c32(0);if(D||!A){c32(D);if(A)b.u8(0x6a);else b.u8(0x72)}c32(MASK);b.u8(0x71,0x6b)};
 const EAX=(A,X,size)=>{b.u8(0x41).s((M-size)|0);r32(X);if(A){r32(A);b.u8(0x6a)}c32(MASK);b.u8(0x71,0x6b)};
 const host=(size)=>{const t=tl('ea',I32);b.u8(0x21).u(t);b.u8(0x41).s((M-size)|0).u8(0x20).u(t);c32(MASK);b.u8(0x71,0x6b)};
 const ld=(op)=>b.u8(op).u(0).u(0);
 // ---- cr fields: fused compares
 const crL=[];// pending compare per field
 let bLive=0;
 const crGet=k=>{crMat(k);get(G.cr+k)};
 const crMat=k=>{const c=crL[k];if(!c)return;crL[k]=null;emitCr(c);set(G.cr+k)};
 const cmpOp=(c,rel)=>{const ty=c.t;const O={i:{lt:0x48,gt:0x4a,eq:0x46},u:{lt:0x49,gt:0x4b,eq:0x46},l:{lt:0x53,gt:0x55,eq:0x51},ul:{lt:0x54,gt:0x56,eq:0x51},d:{lt:0x63,gt:0x64,eq:0x61}}[ty];b.u8(0x20).u(c.a);if(c.k!==undefined){if(ty==='i'||ty==='u'){if(c.k===0&&rel==='eq'){b.u8(0x45);return}c32(c.k)}else c64(c.k)}else b.u8(0x20).u(c.b);b.u8(O[rel])};
 const emitCr=c=>{cmpOp(c,'lt');c32(3);b.u8(0x74);cmpOp(c,'gt');c32(2);b.u8(0x74,0x72);cmpOp(c,'eq');c32(1);b.u8(0x74,0x72);if(c.t==='d'){b.u8(0x20).u(c.a).u8(0x20).u(c.a).u8(0x62).u8(0x20).u(c.b).u8(0x20).u(c.b).u8(0x62,0x72,0x72)}else{get(G.so);b.u8(0x72)}};
 const LVT={i:I32,u:I32,l:I64,ul:I64,d:F64};
 const cmp=(k,t,pa,pb,kk)=>{const a=tl('ca'+k+LVT[t],LVT[t]);pa();b.u8(0x21).u(a);let bb;if(pb){bb=tl('cb'+k+LVT[t],LVT[t]);pb();b.u8(0x21).u(bb)}crL[k]={t,a,b:bb,k:kk};val.delete(G.cr+k);dirty.delete(G.cr+k)};
 const rc0=D=>{if(cur0)cmp(0,'i',()=>r32(D),null,0)};
 let cur0=true;// is cr0 needed after this instruction
 // ---- branch condition: leaves i32 on the stack
 const cond=(bo,BI)=>{const noc=bo&16,noctr=bo&4;if(!noctr){get(G.ctr);c32(1);b.u8(0x6b);const l=rl(G.ctr);b.u8(0x22).u(l);dirty.add(G.ctr);val.add(G.ctr);if(bo&2)b.u8(0x45);else{c32(0);b.u8(0x47)}}
  if(!noc){const k=BI>>2,bit=BI&3,c=crL[k],want=bo&8;if(c&&bit<3&&true){cmpOp(c,['lt','gt','eq'][bit]);if(!want)b.u8(0x45)}else{crGet(k);c32(8>>bit);b.u8(0x71);if(want){c32(0);b.u8(0x47)}else b.u8(0x45)}if(!noctr)b.u8(0x71)}
  else if(noctr)c32(1)};
 const flushCr=mask=>{for(let k=0;k<8;k++)if(crL[k]){if(mask>>k&1)crMat(k);else crL[k]=null}};
 const pcL=local(I32);let depth=0;// blocks nested: inside code i, label of block j>i is j-i-1 ; loop label is n-1-i
 let ci=0,ifd=0;
 const jump=t=>{if(bi.has(t)){const j=bi.get(t);if(j>ci)b.u8(0x0c).u(j-ci-1+ifd);else{c32(j);b.u8(0x21).u(pcL).u8(0x0c).u(n-1-ci+ifd)}}else{const g=F.get(t);if(!g){c32(t);c32(1);b.u8(0x10).u(MF_).u8(0x00)}else b.u8(0x12).u(g.ix)}};
 const callee=t=>{const g=F.get(t);if(g)b.u8(0x10).u(g.ix);else{c32(t);c32(2);b.u8(0x10).u(MF_)}};
 const tblIx=()=>{get(G.ctr);c32(LO);b.u8(0x6b);c32(2);b.u8(0x76)};
 const indirect_=tail=>{tblIx();if(!tail)flushAll();else flushAll();b.u8(tail?0x13:0x11).u(T0).u(0)};
 const flushAll=()=>{flushCr(tailMask);flush()};let tailMask=255;
 const afterCall=()=>{inval();crL.fill(null)};
 // vectors
 const shuf=l=>{vop(b,VO.shuffle);for(let j=0;j<16;j++){const s=l[15-j];b.u8(s<16?15-s:16+15-(s-16))}};// l: big-endian byte picks
 const vc=(...by)=>{vop(b,VO.const);for(let j=0;j<16;j++)b.u8(by[15-j]&255)};const vsp=x=>vc(...Array(16).fill(x));
 const v2=(op)=>(D,A,X)=>{v(A);v(X);vop(b,op);VS(D)};
 const seq=(a,n)=>Array.from({length:n},(_,i)=>a+i);
 const V2={vaddubm:110,vadduhm:142,vadduwm:174,vaddubs:112,vadduhs:144,vaddsbs:111,vaddshs:143,vsububm:113,vsubuhm:145,vsubuwm:177,vsububs:115,vsubuhs:147,vsubsbs:114,vsubshs:146,vmaxub:121,vmaxuh:153,vmaxuw:185,vmaxsb:120,vmaxsh:152,vmaxsw:184,vminub:119,vminuh:151,vminuw:183,vminsb:118,vminsh:150,vminsw:182,vavgub:123,vavguh:155,vand:78,vandc:79,vor:80,vxor:81,vaddfp:228,vsubfp:229,vmulfp:230,vmaxfp:233,vminfp:232};
 const VC={vcmpequb:[35,99],vcmpequh:[45,131],vcmpequw:[55,163],vcmpeqfp:[65,163],vcmpgefp:[70,163],vcmpgtub:[40,99],vcmpgtuh:[50,131],vcmpgtuw:[60,163],vcmpgtfp:[68,163],vcmpgtsb:[39,99],vcmpgtsh:[49,131],vcmpgtsw:[59,163]};
 const swzS=(neg)=>{/* stack: vec, i32 n */b.u8(0x21).u(tl('sn',I32));vop(b,VO.const);b.u8(...seq(0,16));b.u8(0x20).u(tl('sn',I32));vop(b,VO.splat8);vop(b,neg?113:110);vop(b,VO.swizzle)};
 const line=(A,X)=>{r32(X);if(A){r32(A);b.u8(0x6a)}b.u8(0x22).u(tl('va',I32));c32(~15&MASK);b.u8(0x71).u8(0x21).u(tl('vb',I32));};
 const lineH=()=>{b.u8(0x41).s((M-16)|0).u8(0x20).u(tl('vb',I32)).u8(0x6b)};
 const off=()=>{b.u8(0x20).u(tl('va',I32));c32(15);b.u8(0x71)};
 function vec(m,w,p){const x=m.endsWith('~');if(x)m=m.slice(0,-1);const D=x?VD(w):w>>>21&31,A=x?VA_(w):w>>>16&31,X=x?VB(w):w>>>11&31,C=w>>>6&31,U=w>>>16&31;const ra=w>>>16&31,rb=w>>>11&31;
  if(m==='vor'&&A===X){v(A);VS(D);return true}if(m==='vxor'&&A===X){vsp(0);VS(D);return true}
  if(V2[m]!==undefined){v2(V2[m])(D,A,X);return true}
  if(VC[m]){v(A);v(X);vop(b,VC[m][0]);VS(D);if(x?w&0x40:w&0x400){v(D);vop(b,VC[m][1]);c32(3);b.u8(0x74);v(D);vop(b,83);b.u8(0x45);c32(1);b.u8(0x74,0x72);crL[6]=null;set(G.cr+6)}return true}
  if(SH[m]!==undefined){v(A);v(X);b.u8(0x10).u(SH[m]);VS(D);return true}
  switch(m){
  case'lvx':EAXv(ra,rb);vop(b,VO.load);b.u(0).u(0);VS(D);return true;
  case'lvebx':case'lvehx':case'lvewx':EAXv(ra,rb);vop(b,VO.load);b.u(0).u(0);VS(D);return true;
  case'stvx':EAXv(ra,rb);v(D);vop(b,VO.store);b.u(0).u(0);return true;
  case'stvewx':case'stvehx':case'stvebx':{const z=m==='stvewx'?4:m==='stvehx'?2:1;line(ra,rb);c32(SCR);v(D);vop(b,VO.store);b.u(0).u(0);
   b.u8(0x41).s((M-z)|0).u8(0x20).u(tl('va',I32));c32(MASK&~(z-1));b.u8(0x71,0x6b);c32(SCR+16-z);off();c32(~(z-1));b.u8(0x71,0x6b);ld(z===4?0x28:z===2?0x2f:0x2d);ld(z===4?0x36:z===2?0x3b:0x3a);return true}
  case'lvlx':line(ra,rb);lineH();vop(b,VO.load);b.u(0).u(0);off();swzS(true);VS(D);return true;
  case'lvrx':line(ra,rb);lineH();vop(b,VO.load);b.u(0).u(0);c32(16);off();b.u8(0x6b);swzS(false);VS(D);return true;
  case'stvlx':case'stvrx':{line(ra,rb);const L_=m==='stvlx';const amt=()=>{if(L_)off();else{c32(16);off();b.u8(0x6b)}};lineH();v(D);amt();swzS(!L_);lineH();vop(b,VO.load);b.u(0).u(0);vsp(255);amt();swzS(!L_);vop(b,82);b.u8()/*bitselect(a,b,mask)*/;vop(b,VO.store);b.u(0).u(0);return true}
  case'lvsl':case'lvsr':{line(ra,rb);if(m==='lvsr'){c32(16);off();b.u8(0x6b)}else off();vop(b,VO.splat8);vc(...seq(0,16));vop(b,110);VS(D);return true}
  case'vperm':{const c=x?w>>>6&7:C;const t=tl('pk',V);v(A);vsp(15);v(c);vsp(31);vop(b,78);b.u8(0x22).u(t);vop(b,113);vop(b,VO.swizzle);v(X);vsp(31);b.u8(0x20).u(t);vop(b,113);vop(b,VO.swizzle);vop(b,80);VS(D);return true}
  case'vsldoi':{const s=w>>>6&15;v(A);v(X);shuf(seq(s,16));VS(D);return true}
  case'vsel':v(X);v(A);v(x?D:C);vop(b,82);VS(D);return true;
  case'vnor':v(A);v(X);vop(b,80);vop(b,77);VS(D);return true;
  case'vmaddfp':if(x){v(A);v(X);vop(b,230);v(D);vop(b,228)}else{v(A);v(C);vop(b,230);v(X);vop(b,228)}VS(D);return true;
  case'vmaddcfp':v(A);v(D);vop(b,230);v(X);vop(b,228);VS(D);return true;
  case'vnmsubfp':if(x){v(D);v(A);v(X);vop(b,230)}else{v(X);v(A);v(C);vop(b,230)}vop(b,229);VS(D);return true;
  case'vmsum3fp':case'vmsum4fp':{const t=tl('dp',V);v(A);v(X);vop(b,230);b.u8(0x21).u(t);const e=i=>{b.u8(0x20).u(t);vop(b,VO.exf32);b.u8(3-i)};e(0);e(1);b.u8(0x92);e(2);if(m==='vmsum4fp'){e(3);b.u8(0x92)}b.u8(0x92);vop(b,VO.splatf32);VS(D);return true}
  case'vrefp':vop(b,VO.const);b.u8(0,0,128,63,0,0,128,63,0,0,128,63,0,0,128,63);v(X);vop(b,231);VS(D);return true;
  case'vrsqrtefp':vop(b,VO.const);b.u8(0,0,128,63,0,0,128,63,0,0,128,63,0,0,128,63);v(X);vop(b,227);vop(b,231);VS(D);return true;
  case'vexptefp':case'vlogefp':{const t=tl('dp',V);v(X);b.u8(0x21).u(t);vsp(0);for(let i=0;i<4;i++){b.u8(0x20).u(t);vop(b,VO.exf32);b.u8(i).u8(0xbb).u8(0x10).u(m==='vexptefp'?EXP2:LOG2).u8(0xb6);vop(b,VO.rpf32);b.u8(i)}VS(D);return true}
  case'vrfim':v(X);vop(b,104);VS(D);return true;case'vrfin':v(X);vop(b,106);VS(D);return true;case'vrfip':v(X);vop(b,103);VS(D);return true;case'vrfiz':v(X);vop(b,105);VS(D);return true;
  case'vcfsx':case'vcfux':v(X);vop(b,m==='vcfsx'?250:251);if(U){fsp(2**-U);vop(b,230)}VS(D);return true;
  case'vctsxs':case'vctuxs':v(X);if(U){fsp(2**U);vop(b,230)}vop(b,m==='vctsxs'?248:249);VS(D);return true;
  case'vmrghb':v(A);v(X);shuf(seq(0,16).map(i=>(i>>1)+(i&1)*16));VS(D);return true;case'vmrglb':v(A);v(X);shuf(seq(0,16).map(i=>8+(i>>1)+(i&1)*16));VS(D);return true;
  case'vmrghh':v(A);v(X);shuf(seq(0,16).map(i=>(i>>2)*2+(i&1)+(i>>1&1)*16));VS(D);return true;case'vmrglh':v(A);v(X);shuf(seq(0,16).map(i=>8+(i>>2)*2+(i&1)+(i>>1&1)*16));VS(D);return true;
  case'vmrghw':v(A);v(X);shuf(seq(0,16).map(i=>(i>>3)*4+(i&3)+(i>>2&1)*16));VS(D);return true;case'vmrglw':v(A);v(X);shuf(seq(0,16).map(i=>8+(i>>3)*4+(i&3)+(i>>2&1)*16));VS(D);return true;
  case'vspltb':v(X);v(X);shuf(Array(16).fill(U&15));VS(D);return true;case'vsplth':v(X);v(X);shuf(seq(0,16).map(i=>(U&7)*2+(i&1)));VS(D);return true;case'vspltw':v(X);v(X);shuf(seq(0,16).map(i=>(U&3)*4+(i&3)));VS(D);return true;
  case'vspltisb':vsp(U<<27>>27);VS(D);return true;case'vspltish':{const k=U<<27>>27;vc(...seq(0,16).map(i=>i&1?k:k>>8));VS(D);return true}case'vspltisw':{const k=U<<27>>27;vc(...seq(0,16).map(i=>k>>(24-8*(i&3))));VS(D);return true}
  case'vslo':case'vsro':v(A);v(X);vop(b,VO.ex8u);b.u8(0);c32(3);b.u8(0x76);c32(15);b.u8(0x71);swzS(m==='vslo');VS(D);return true;
  case'vsl':case'vsr':{const sn=tl('sn',I32),lft=m==='vsl';v(X);vop(b,VO.ex8u);b.u8(0);c32(7);b.u8(0x71).u8(0x21).u(sn);v(A);b.u8(0x20).u(sn);vop(b,lft?203:205);v(A);vsp(0);vop(b,VO.shuffle);b.u8(...(lft?[16,16,16,16,16,16,16,16,0,1,2,3,4,5,6,7]:[8,9,10,11,12,13,14,15,16,16,16,16,16,16,16,16]));c32(1);vop(b,lft?205:203);c32(63);b.u8(0x20).u(sn).u8(0x6b);vop(b,lft?205:203);vop(b,80);VS(D);return true}
  case'vpkuhum':v(A);v(X);shuf(seq(0,16).map(i=>i*2+1));VS(D);return true;case'vpkuwum':v(A);v(X);shuf(seq(0,16).map(i=>(i>>1)*4+2+(i&1)));VS(D);return true;
  case'vpkuhus':{const lim=()=>{vc(...seq(0,16).map(i=>i&1?255:0));vop(b,151)};v(X);lim();v(A);lim();vop(b,102);VS(D);return true}
  case'vpkuwus':{const lim=()=>{vc(...seq(0,16).map(i=>i&2?255:0));vop(b,183)};v(X);lim();v(A);lim();vop(b,134);VS(D);return true}
  case'vpkshus':v(X);v(A);vop(b,102);VS(D);return true;case'vpkshss':v(X);v(A);vop(b,101);VS(D);return true;case'vpkswss':v(X);v(A);vop(b,133);VS(D);return true;case'vpkswus':v(X);v(A);vop(b,134);VS(D);return true;
  case'vupkhsb':v(X);vop(b,136);VS(D);return true;case'vupklsb':v(X);vop(b,135);VS(D);return true;case'vupkhsh':v(X);vop(b,168);VS(D);return true;case'vupklsh':v(X);vop(b,167);VS(D);return true;
  case'vavgsh':case'vavgsb':{const h=m==='vavgsh',k=()=>vc(...seq(0,16).map(i=>h&&i&1?0:128));v(A);k();vop(b,81);v(X);k();vop(b,81);vop(b,h?155:123);k();vop(b,81);VS(D);return true}
  case'vaddsws':{const s=tl('ss',V);v(A);v(X);vop(b,174);b.u8(0x21).u(s);v(A);c32(31);vop(b,172);vc(...seq(0,16).map(i=>i&3?255:127));vop(b,81);b.u8(0x20).u(s);v(A);b.u8(0x20).u(s);vop(b,81);v(X);b.u8(0x20).u(s);vop(b,81);vop(b,78);c32(31);vop(b,172);vop(b,82);VS(D);return true}
  case'vsubsws':{const s=tl('ss',V);v(A);v(X);vop(b,177);b.u8(0x21).u(s);v(A);c32(31);vop(b,172);vc(...seq(0,16).map(i=>i&3?255:127));vop(b,81);b.u8(0x20).u(s);v(A);b.u8(0x20).u(s);vop(b,81);v(A);v(X);vop(b,81);vop(b,78);c32(31);vop(b,172);vop(b,82);VS(D);return true}
  case'vadduws':{const s=tl('ss',V);v(A);v(X);vop(b,174);b.u8(0x22).u(s).u8(0x20).u(s);v(A);vop(b,58);vop(b,80);VS(D);return true}
  case'vsubuws':v(A);v(A);v(X);vop(b,183);vop(b,177);VS(D);return true;
  case'vcmpbfp':{v(A);v(X);vop(b,68);vc(...seq(0,16).map(i=>i&3?0:128));vop(b,78);v(A);v(X);vop(b,225);vop(b,67);vc(...seq(0,16).map(i=>i&3?0:64));vop(b,78);vop(b,80);VS(D);if(x?w&0x40:w&0x400){v(D);vop(b,83);b.u8(0x45);c32(1);b.u8(0x74);crL[6]=null;set(G.cr+6)}return true}
  case'vpermwi':{const k=(w>>>16&31)|(w>>>1&0xe0);v(X);v(X);shuf(seq(0,16).map(i=>(k>>(6-2*(i>>2))&3)*4+(i&3)));VS(D);return true}
  case'vrlimi':{const z=w>>>6&3;v(D);v(X);shuf(seq(0,16).map(i=>{const q=i>>2;return U&(8>>q)?16+((q+z)&3)*4+(i&3):i}));VS(D);return true}
  case'vupkd3d':{const t=U>>2;const s=tl('dp',V);
   if(t===0){v(X);vc(...seq(0,16).map(i=>i&3?0:0x3f).map((q,i)=>i&3?(i&3)===1?0x80:0:q));/* 3f80 00 xx */shuf([16,17,18,13,16,17,18,14,16,17,18,15,16,17,18,12]);VS(D);return true}
   if(t===1){v(X);vop(b,167);b.u8(0x21).u(s);b.u8(0x20).u(s);vc(0x40,0x40,0,0,0x40,0x40,0,0,0x40,0x40,0,0,0x40,0x40,0,0);vop(b,174);vc(0,0,0,0,0,0,0,0,0,0,0,0,0x3f,0x80,0,0);/* words 2,3 = shorts */shuf([8,9,10,11,12,13,14,15,24,25,26,27,28,29,30,31]);VS(D);return true}
   if(t===4){v(X);vop(b,167);vc(0x40,0x40,0,0,0x40,0x40,0,0,0x40,0x40,0,0,0x40,0x40,0,0);vop(b,174);VS(D);return true}
   if(t===3||t===5){b.u8();v(X);b.u8(0x21).u(s);const h=k=>{// half at lane k -> f32
     const e=tl('hf',I32);b.u8(0x20).u(s);vop(b,VO.ex16u);b.u8(k).u8(0x22).u(e);c32(0x8000);b.u8(0x71);c32(16);b.u8(0x74);b.u8(0x20).u(e);c32(0x7c00);b.u8(0x71).u8(0x04,I32);b.u8(0x20).u(e);c32(0x7fff);b.u8(0x71);c32(0x1c000);b.u8(0x6a);c32(13);b.u8(0x74).u8(0x05);c32(0);b.u8(0x0b).u8(0x72)};
     if(t===3){vc(0,0,0,0,0,0,0,0,0,0,0,0,0x3f,0x80,0,0);h(1);vop(b,VO.rp32);b.u8(3);h(0);vop(b,VO.rp32);b.u8(2)}else{vsp(0);for(let i=0;i<4;i++){h(i);vop(b,VO.rp32);b.u8(i)}}VS(D);return true}
   if(t===2){const e=tl('hf',I32);v(X);vop(b,VO.ex32);b.u8(0).u8(0x21).u(e);vsp(0);[[22,3],[12,2],[2,1]].forEach(([sl,l])=>{b.u8(0x20).u(e);c32(sl);b.u8(0x74);c32(22);b.u8(0x75);c32(0x40400000);b.u8(0x6a);vop(b,VO.rp32);b.u8(l)});b.u8(0x20).u(e);c32(30);b.u8(0x76);c32(0x3f800000);b.u8(0x72);vop(b,VO.rp32);b.u8(0);VS(D);return true}
   return false}
  case'vpkd3d':{const t=w>>>18&7,mask=w>>>16&3,sh=w>>>6&3,s=tl('dp',V),e=tl('hf',I32);const S=k=>{b.u8(0x20).u(s);vop(b,VO.ex32);b.u8(k)};v(X);b.u8(0x21).u(s);
   const half=k=>{const q=tl('hq',I32),a=tl('ha',I32);S(k);b.u8(0x22).u(a);c32(0x7fffffff);b.u8(0x71).u8(0x21).u(q);b.u8(0x20).u(q);c32(0x477fe000);b.u8(0x4b).u8(0x04,I32);c32(0x7fff);b.u8(0x05);b.u8(0x20).u(q);c32(0x38800000);b.u8(0x49).u8(0x04,I32);b.u8(0x20).u(q).u8(0xbe);b.u8(0x43,0,0,0x80,0x4b);b.u8(0x94);b.u8(0xfc,1);b.u8(0x05);b.u8(0x20).u(q);c32(0x38000000);b.u8(0x6b);c32(13);b.u8(0x76).u8(0x0b).u8(0x0b);b.u8(0x20).u(a);c32(16);b.u8(0x76);c32(0x8000);b.u8(0x71,0x72)};
   if(t===0){b.u8(0x20).u(s);fsp(3);vop(b,235);/*pmax*/vop(b,VO.const);b.u8(255,0,0x40,0x40,255,0,0x40,0x40,255,0,0x40,0x40,255,0,0x40,0x40);vop(b,234);b.u8(0x21).u(s);const y=(k,sh_)=>{b.u8(0x20).u(s);vop(b,VO.ex8u);b.u8(k);if(sh_){c32(sh_);b.u8(0x74)}};y(12,16);y(8,8);b.u8(0x72);y(4,0);b.u8(0x72);y(0,24);b.u8(0x72).u8(0x21).u(e);
     if(mask===3&&sh===3){v(D);c32(0);vop(b,VO.rp32);b.u8(0);VS(D);return true}v(D);b.u8(0x20).u(e);vop(b,VO.rp32);b.u8(sh);if(mask>=2&&sh<3){c32(0);vop(b,VO.rp32);b.u8(sh+1)}VS(D);return true}
   const ns=k=>{S(k);c32(0x40400000);b.u8(0x6b).u8(0x21).u(e);b.u8(0x20).u(e);c32(32767);b.u8(0x20).u(e);c32(32767);b.u8(0x48,0x1b).u8(0x22).u(e);c32(-32767);b.u8(0x20).u(e);c32(-32767);b.u8(0x4a,0x1b)};
   if(t===1){v(D);ns(3);c32(16);b.u8(0x74);ns(2);c32(65535);b.u8(0x71,0x72);vop(b,VO.rp32);b.u8(sh);VS(D);return true}
   if(t===4||t===5){v(D);for(let i=0;i<4;i++){const o=3-i+2*sh;if(o>7)continue;t===4?ns(3-i):half(3-i);vop(b,VO.rp16);b.u8(o)}VS(D);return true}
   if(t===3){v(D);for(let i=0;i<2;i++){half(3-i);vop(b,VO.rp16);b.u8(1-i+2*sh)}VS(D);return true}
   if(t===2){c32(0);b.u8(0x21).u(e);const q=(k,m_,lo_,hi_,s_)=>{b.u8(0x20).u(e).u8(0x20).u(s);vop(b,VO.exf32);b.u8(k);f32c(lo_);b.u8(0x97);f32c(hi_);b.u8(0x96).u8(0xbc);c32(m_);b.u8(0x71);if(s_){c32(s_);b.u8(0x74)}b.u8(0x72).u8(0x21).u(e)};const S10=2**-22;q(3,1023,3-511*S10,3+511*S10,0);q(2,1023,3-511*S10,3+511*S10,10);q(1,1023,3-511*S10,3+511*S10,20);q(0,3,1,1+3*2**-23,30);v(D);b.u8(0x20).u(e);vop(b,VO.rp32);b.u8(sh);VS(D);return true}
   return false}
  case'mfvscr':vsp(0);VS(D);return true;case'mtvscr':return true}
  return false}
 const f32b=x=>{const q=Buffer.alloc(4);q.writeFloatLE(x);return[...q]};const f32c=x=>b.u8(0x43,...f32b(x));const fsp=x=>{vop(b,VO.const);const q=f32b(x);b.u8(...q,...q,...q,...q)};
 const EAXv=(A,X)=>{b.u8(0x41).s((M-16)|0);r32(X);if(A){r32(A);b.u8(0x6a)}c32(MASK&~15);b.u8(0x71,0x6b)};
 const sgl=()=>b.u8(0xb6,0xbb);// round to single
 const mask32=(mb,me)=>{const a=0xffffffff>>>mb,z=me===31?0xffffffff:~(0xffffffff>>>(me+1))>>>0;return(mb<=me?a&z:a|z)>>>0};
 const mask64=(mb,me)=>{const a=(1n<<BigInt(64-mb))-1n,z=((1n<<64n)-1n)^((1n<<BigInt(63-me))-1n);return mb<=me?a&z:a|z};
 const ca=()=>set(G.ca);
 function ins(p,w,m){const D=w>>>21&31,A=w>>>16&31,X=w>>>11&31,Cc=w>>>6&31,im=s16(w&0xffff),ui=w&0xffff,op=w>>>26,rc=w&1;
  const L1=(o,ext)=>{EA(A,im,sz(o));ld(o);if(ext)ext()},wb=()=>{r(A);c64(im);b.u8(0x7c);R(A)},wbx=()=>{r(A);r(X);b.u8(0x7c);R(A)};
  const loadD=(o,u)=>{EA(A,im,sz(o));ld(o);if(u){const t=tl('lt',I64);b.u8(0x21).u(t);wb();b.u8(0x20).u(t)}R(D)};const loadX=(o,u)=>{EAX(A,X,sz(o));ld(o);if(u){const t=tl('lt',I64);b.u8(0x21).u(t);wbx();b.u8(0x20).u(t)}R(D)};
  const stD=(o,u)=>{EA(A,im,sz(o));r(D);ld(o);if(u)wb()},stX=(o,u)=>{EAX(A,X,sz(o));r(D);ld(o);if(u)wbx()};
  const bin=(o,S,Y,Z)=>{r(S);r(Y);b.u8(o);R(Z);if(rc)rc0(Z)};
  switch(m){
  case'addi':if(A){r(A);c64(im);b.u8(0x7c)}else c64(im);R(D);return;case'addis':if(A){r(A);c64(im*65536);b.u8(0x7c)}else c64(im*65536);R(D);return;
  case'mulli':r(A);c64(im);b.u8(0x7e);R(D);return;
  case'addic':case'addic.':{const t=tl('t0',I32);r32(A);b.u8(0x21).u(t);r(A);c64(im);b.u8(0x7c);R(D);r32(D);b.u8(0x20).u(t).u8(0x49);ca();if(im===0){c32(0);ca()}if(m==='addic.')rc0(D);return}
  case'subfic':{const t=tl('t0',I32);r32(A);b.u8(0x21).u(t);c64(im);r(A);b.u8(0x7d);R(D);b.u8(0x20).u(t);c32(im);b.u8(0x4d);ca();return}
  case'cmpi':if(w>>>21&1)cmp(w>>>23&7,'l',()=>r(A),null,im);else cmp(w>>>23&7,'i',()=>r32(A),null,im);return;
  case'cmpli':if(w>>>21&1)cmp(w>>>23&7,'ul',()=>r(A),null,ui);else cmp(w>>>23&7,'u',()=>r32(A),null,ui);return;
  case'cmp':if(w>>>21&1)cmp(w>>>23&7,'l',()=>r(A),()=>r(X));else cmp(w>>>23&7,'i',()=>r32(A),()=>r32(X));return;
  case'cmpl':if(w>>>21&1)cmp(w>>>23&7,'ul',()=>r(A),()=>r(X));else cmp(w>>>23&7,'u',()=>r32(A),()=>r32(X));return;
  case'ori':if(!ui&&A===D)return;r(D);if(ui){c64(ui);b.u8(0x84)}R(A);return;case'oris':r(D);c64(ui*65536);b.u8(0x84);R(A);return;case'xori':r(D);c64(ui);b.u8(0x85);R(A);return;case'xoris':r(D);c64(ui*65536);b.u8(0x85);R(A);return;
  case'andi.':r(D);c64(ui);b.u8(0x83);R(A);rc0(A);return;case'andis.':r(D);c64(ui*65536);b.u8(0x83);R(A);rc0(A);return;
  case'rlwinm':{const mb=Cc,me=w>>>1&31,k=mask32(mb,me);r32(D);if(X&&!(me===31-X&&mb===0)&&!(mb===32-X&&me===31)){c32(X);b.u8(0x77);if(k!==0xffffffff){c32(k|0);b.u8(0x71)}}else if(!X){if(k!==0xffffffff){c32(k|0);b.u8(0x71)}}else if(mb===0){c32(X);b.u8(0x74)}else{c32(32-X);b.u8(0x76)}R32(A);if(rc)rc0(A);return}
  case'rlwnm':{const k=mask32(Cc,w>>>1&31);r32(D);r32(X);b.u8(0x77);c32(k|0);b.u8(0x71);R32(A);if(rc)rc0(A);return}
  case'rlwimi':{const k=mask32(Cc,w>>>1&31);r32(D);if(X){c32(X);b.u8(0x77)}c32(k|0);b.u8(0x71);r32(A);c32(~k);b.u8(0x71,0x72);x64();r(A);c64(-0x100000000);b.u8(0x83,0x84);R(A);if(rc)rc0(A);return}
  case'rldicl':case'rldicr':case'rldic':case'rldimi':{const s=X|(w&2)<<4,q=Cc|(w&32),k=m==='rldicl'?mask64(q,63):m==='rldicr'?mask64(0,q):mask64(q,63-s);r(D);if(s){b.u8(0x42).s(BigInt(s)).u8(0x89)}b.u8(0x42).s(BigInt.asIntN(64,k)).u8(0x83);if(m==='rldimi'){r(A);b.u8(0x42).s(BigInt.asIntN(64,~k)).u8(0x83,0x84)}R(A);if(rc)rc0(A);return}
  case'rldcl':case'rldcr':{const q=Cc|(w&32),k=m==='rldcl'?mask64(q,63):mask64(0,q);r(D);r(X);b.u8(0x89).u8(0x42).s(BigInt.asIntN(64,k)).u8(0x83);R(A);if(rc)rc0(A);return}
  case'lwz':loadD(0x35);return;case'lwzu':loadD(0x35,1);return;case'lbz':loadD(0x31);return;case'lbzu':loadD(0x31,1);return;case'lhz':loadD(0x33);return;case'lhzu':loadD(0x33,1);return;case'lha':loadD(0x32);return;case'lhau':loadD(0x32,1);return;
  case'stw':stD(0x3e);return;case'stwu':stD(0x3e,1);return;case'stb':stD(0x3c);return;case'stbu':stD(0x3c,1);return;case'sth':stD(0x3d);return;case'sthu':stD(0x3d,1);return;
  case'ld':case'ldu':case'lwa':{const i=s16(w&0xfffc),o=m==='lwa'?0x34:0x29;EA(A,i,sz(o));ld(o);if(m==='ldu'){const t=tl('lt',I64);b.u8(0x21).u(t);r(A);c64(i);b.u8(0x7c);R(A);b.u8(0x20).u(t)}R(D);return}
  case'std':case'stdu':{const i=s16(w&0xfffc);EA(A,i,8);r(D);ld(0x37);if(m==='stdu'){r(A);c64(i);b.u8(0x7c);R(A)}return}
  case'lwzx':case'lwarx':loadX(0x35);return;case'lwzux':loadX(0x35,1);return;case'lbzx':loadX(0x31);return;case'lbzux':loadX(0x31,1);return;case'lhzx':loadX(0x33);return;case'lhzux':loadX(0x33,1);return;case'lhax':loadX(0x32);return;case'lhaux':loadX(0x32,1);return;case'lwax':loadX(0x34);return;case'lwaux':loadX(0x34,1);return;case'ldx':case'ldarx':loadX(0x29);return;case'ldux':loadX(0x29,1);return;
  case'stwx':stX(0x3e);return;case'stwux':stX(0x3e,1);return;case'stbx':stX(0x3c);return;case'stbux':stX(0x3c,1);return;case'sthx':stX(0x3d);return;case'sthux':stX(0x3d,1);return;case'stdx':stX(0x37);return;case'stdux':stX(0x37,1);return;
  case'stwcx':case'stdcx':stX(m==='stwcx'?0x3e:0x37);crL[0]=null;c32(2);set(G.cr);return;
  case'lwbrx':EAX(A,X,4);ld(0x28);bsw();R32(D);return;case'lhbrx':EAX(A,X,2);ld(0x2f);bsh();R32(D);return;case'stwbrx':EAX(A,X,4);r32(D);bsw();ld(0x36);r32(X);if(A){r32(A);b.u8(0x6a)}r32(D);b.u8(0x10).u(MMIO);return;case'sthbrx':EAX(A,X,2);r32(D);bsh();ld(0x3b);return;
  case'lfs':EA(A,im,4);ld(0x2a);b.u8(0xbb);FR(D);return;case'lfsu':EA(A,im,4);ld(0x2a);b.u8(0xbb);FR(D);wb();return;case'lfsx':EAX(A,X,4);ld(0x2a);b.u8(0xbb);FR(D);return;case'lfsux':EAX(A,X,4);ld(0x2a);b.u8(0xbb);FR(D);wbx();return;
  case'lfd':EA(A,im,8);ld(0x2b);FR(D);return;case'lfdu':EA(A,im,8);ld(0x2b);FR(D);wb();return;case'lfdx':EAX(A,X,8);ld(0x2b);FR(D);return;case'lfdux':EAX(A,X,8);ld(0x2b);FR(D);wbx();return;
  case'stfs':EA(A,im,4);fr(D);b.u8(0xb6);ld(0x38);return;case'stfsu':EA(A,im,4);fr(D);b.u8(0xb6);ld(0x38);wb();return;case'stfsx':EAX(A,X,4);fr(D);b.u8(0xb6);ld(0x38);return;case'stfsux':EAX(A,X,4);fr(D);b.u8(0xb6);ld(0x38);wbx();return;
  case'stfd':EA(A,im,8);fr(D);ld(0x39);return;case'stfdu':EA(A,im,8);fr(D);ld(0x39);wb();return;case'stfdx':EAX(A,X,8);fr(D);ld(0x39);return;case'stfdux':EAX(A,X,8);fr(D);ld(0x39);wbx();return;
  case'stfiwx':EAX(A,X,4);fr(D);b.u8(0xbd,0xa7);ld(0x36);return;
  case'add':bin(0x7c,A,X,D);return;case'subf':bin(0x7d,X,A,D);return;case'mulld':bin(0x7e,A,X,D);return;case'and':bin(0x83,D,X,A);return;case'xor':bin(0x85,D,X,A);return;
  case'or':if(D===X){if(D===A){if(D===31){flushCr(255);flush();b.u8(0x10).u(H_SAVEY)}return}r(D);R(A);if(rc)rc0(A);return}bin(0x84,D,X,A);return;
  case'andc':r(D);r(X);c64(-1);b.u8(0x85,0x83);R(A);if(rc)rc0(A);return;case'orc':r(D);r(X);c64(-1);b.u8(0x85,0x84);R(A);if(rc)rc0(A);return;case'nor':r(D);r(X);b.u8(0x84);c64(-1);b.u8(0x85);R(A);if(rc)rc0(A);return;case'nand':r(D);r(X);b.u8(0x83);c64(-1);b.u8(0x85);R(A);if(rc)rc0(A);return;case'eqv':r(D);r(X);b.u8(0x85);c64(-1);b.u8(0x85);R(A);if(rc)rc0(A);return;
  case'neg':c64(0);r(A);b.u8(0x7d);R(D);if(rc)rc0(D);return;
  case'mullw':r32(A);s64();r32(X);s64();b.u8(0x7e);R(D);if(rc)rc0(D);return;case'mulhw':case'mulhwu':{const e=m==='mulhw'?0xac:0xad;r32(A);b.u8(e);r32(X);b.u8(e);b.u8(0x7e);c64(32);b.u8(0x88);R(D);if(rc)rc0(D);return}
  case'mulhd':case'mulhdu':{warn[m]=(warn[m]||0)+1;const s=m==='mulhd';// 64x64 high part
   const q=(k)=>tl('mh'+k,I64);const lo=i=>{r(i);b.u8(0x42).s(0xffffffffn).u8(0x83)},hi=i=>{r(i);c64(32);b.u8(s?0x87:0x88)};lo(A);lo(X);b.u8(0x7e);c64(32);b.u8(0x88);hi(A);lo(X);b.u8(0x7e,0x7c).u8(0x21).u(q(0));lo(A);hi(X);b.u8(0x7e).u8(0x20).u(q(0)).u8(0x42).s(0xffffffffn).u8(0x83,0x7c);c64(32);b.u8(s?0x87:0x88);hi(A);hi(X);b.u8(0x7e,0x7c).u8(0x20).u(q(0));c64(32);b.u8(s?0x87:0x88,0x7c);R(D);return}
  case'divw':case'divwu':case'divd':case'divdu':{const L_=m[3]==='d',sg=!m.endsWith('u'),g=L_?r:r32,t=tl(L_?'dvl':'dvw',L_?I64:I32),a=tl(L_?'dal':'daw',L_?I64:I32);g(X);b.u8(0x21).u(t);g(A);b.u8(0x21).u(a);b.u8(0x20).u(t).u8(L_?0x50:0x45);if(sg){b.u8(0x20).u(a);L_?b.u8(0x42).s(-0x8000000000000000n):c32(-0x80000000);b.u8(L_?0x51:0x46).u8(0x20).u(t);L_?c64(-1):c32(-1);b.u8(L_?0x51:0x46,0x71,0x72)}b.u8(0x04,L_?I64:I32);L_?c64(0):c32(0);b.u8(0x05).u8(0x20).u(a).u8(0x20).u(t).u8(L_?(sg?0x7f:0x80):(sg?0x6d:0x6e)).u8(0x0b);L_?R(D):R32(D);if(rc)rc0(D);return}
  case'addc':{const t=tl('t0',I32);r32(A);b.u8(0x21).u(t);r(A);r(X);b.u8(0x7c);R(D);r32(D);b.u8(0x20).u(t).u8(0x49);ca();if(rc)rc0(D);return}
  case'subfc':{r32(A);r32(X);b.u8(0x4d);const t=tl('t0',I32);b.u8(0x21).u(t);r(X);r(A);b.u8(0x7d);R(D);b.u8(0x20).u(t);ca();if(rc)rc0(D);return}
  case'adde':case'addze':case'addme':case'subfe':case'subfze':case'subfme':{const t=tl('t1',I64),sub=m[0]==='s';const Y=()=>{if(m==='adde'||m==='subfe')r32(X);else c32(m.endsWith('ze')?0:-1);x64()};
   if(m==='addze'){const o=tl('t0',I32);r32(A);b.u8(0x21).u(o);r(A);get(G.ca);x64();b.u8(0x7c);R(D);r32(D);b.u8(0x20).u(o).u8(0x49);ca();if(rc)rc0(D);return}
   r32(A);if(sub){c32(-1);b.u8(0x73)}x64();Y();b.u8(0x7c);get(G.ca);x64();b.u8(0x7c).u8(0x21).u(t);// 64-bit result for the register
   if(sub){r(A);c64(-1);b.u8(0x85)}else r(A);if(m==='adde'||m==='subfe')r(X);else c64(m.endsWith('ze')?0:-1);b.u8(0x7c);get(G.ca);x64();b.u8(0x7c);R(D);b.u8(0x20).u(t);c64(32);b.u8(0x88,0xa7);ca();if(rc)rc0(D);return}
  case'slw':case'srw':{r32(D);x64();r(X);c64(63);b.u8(0x83);b.u8(m==='slw'?0x86:0x88);b.u8(0xa7);R32(A);if(rc)rc0(A);return}
  case'sraw':{const s=tl('t0',I32),q=tl('t2',I32);r32(X);c32(63);b.u8(0x71).u8(0x21).u(s);r32(D);b.u8(0x21).u(q);b.u8(0x20).u(q);s64();b.u8(0x20).u(s);x64();b.u8(0x87);R(A);b.u8(0x20).u(q);c32(0);b.u8(0x48);b.u8(0x20).u(q);s64();c64(-1);b.u8(0x20).u(s);x64();b.u8(0x86);c64(-1);b.u8(0x85,0x83,0x50,0x45,0x71);ca();if(rc)rc0(A);return}
  case'srawi':{const q=tl('t2',I32);r32(D);b.u8(0x21).u(q);b.u8(0x20).u(q);if(X){c32(X);b.u8(0x75)}s64();R(A);if(X){b.u8(0x20).u(q);c32(0);b.u8(0x48).u8(0x20).u(q);c32((1<<X)-1);b.u8(0x71);c32(0);b.u8(0x47,0x71)}else c32(0);ca();if(rc)rc0(A);return}
  case'sld':case'srd':{r(X);c64(64);b.u8(0x83,0x50).u8(0x04,I64);r(D);r(X);b.u8(m==='sld'?0x86:0x88).u8(0x05);c64(0);b.u8(0x0b);R(A);if(rc)rc0(A);return}
  case'srad':{const s=tl('t1',I64),q=tl('t3',I64);r(X);c64(127);b.u8(0x83).u8(0x21).u(s);r(D);b.u8(0x21).u(q);b.u8(0x20).u(q).u8(0x20).u(s);c64(63);b.u8(0x20).u(s);c64(63);b.u8(0x58,0x1b).u8(0x22).u(s).u8(0x87);R(A);b.u8(0x20).u(q);c64(0);b.u8(0x53).u8(0x20).u(q);c64(1);b.u8(0x20).u(s).u8(0x86);c64(1);b.u8(0x7d,0x83,0x50,0x45,0x71);ca();if(rc)rc0(A);return}
  case'sradi':{const s=X|(w&2)<<4,q=tl('t3',I64);r(D);b.u8(0x21).u(q).u8(0x20).u(q);c64(s);b.u8(0x87);R(A);if(s){b.u8(0x20).u(q);c64(0);b.u8(0x53).u8(0x20).u(q).u8(0x42).s((1n<<BigInt(s))-1n).u8(0x83,0x50,0x45,0x71)}else c32(0);ca();if(rc)rc0(A);return}
  case'cntlzw':r32(D);b.u8(0x67);R32(A);if(rc)rc0(A);return;case'cntlzd':r(D);b.u8(0x79);R(A);if(rc)rc0(A);return;
  case'extsb':r(D);b.u8(0xc2);R(A);if(rc)rc0(A);return;case'extsh':r(D);b.u8(0xc3);R(A);if(rc)rc0(A);return;case'extsw':r(D);b.u8(0xc4);R(A);if(rc)rc0(A);return;
  case'dcbz':{b.u8();const big=w>>>21&1,z=big?128:32;b.u8(0x41).s((M-z)|0);r32(X);if(A){r32(A);b.u8(0x6a)}c32(MASK&~(z-1));b.u8(0x71,0x6b);c32(0);c32(z);b.u8(0xfc,11,0);return}
  case'dcbt':case'dcbtst':case'dcbf':case'dcbst':case'dcbi':case'icbi':case'sync':case'isync':case'eieio':case'twi':case'tdi':case'tw':case'td':return;
  case'mfspr':{const s=(w>>>16&31)|(w>>>11&31)<<5;if(s===8){get(G.lr);R32(D)}else if(s===9){get(G.ctr);R32(D)}else if(s===1){get(G.ca);c32(29);b.u8(0x74);get(G.so);c32(31);b.u8(0x74,0x72);R32(D)}else if(s===268){b.u8(0x10).u(TB);b.u8(0xfc,7);R(D)}else if(s===287){c64(0x710800);R(D)}else{c64(s===256?-1:0);R(D);warn['mfspr'+s]=(warn['mfspr'+s]||0)+1}return}
  case'mtspr':{const s=(w>>>16&31)|(w>>>11&31)<<5;if(s===8){r32(D);set(G.lr)}else if(s===9){r32(D);set(G.ctr)}else if(s===1){r32(D);c32(29);b.u8(0x76);c32(1);b.u8(0x71);ca()}else warn['mtspr'+s]=(warn['mtspr'+s]||0)+1;return}
  case'mftb':b.u8(0x10).u(TB);b.u8(0xfc,7);R(D);return;
  case'mfmsr':get(G.msr);R32(D);return;case'mtmsr':case'mtmsrd':r32(D);set(G.msr);return;
  case'mfcr':for(let k=0;k<8;k++){crGet(k);if(k<7){c32(28-4*k);b.u8(0x74)}if(k)b.u8(0x72)}R32(D);return;
  case'mtcrf':for(let k=0;k<8;k++)if(mtc(w)>>k&1){crL[k]=null;r32(D);c32(28-4*k);b.u8(0x76);c32(15);b.u8(0x71);set(G.cr+k)}return;
  case'mcrf':crGet(w>>>18&7);crL[w>>>23&7]=null;set(G.cr+(w>>>23&7));return;
  case'cror':case'crorc':case'crand':case'crandc':case'crxor':case'crnor':case'crnand':case'creqv':{const bt=i=>{crGet(i>>2);c32(3-(i&3));b.u8(0x76);c32(1);b.u8(0x71)};const k=D>>2;crMat(k);bt(A);bt(X);if(m==='crorc'||m==='crandc'){c32(1);b.u8(0x73)}b.u8({o:0x72,a:0x71,x:0x73,n:m==='crnor'?0x72:0x71,e:0x73}[m[2]]);if(m[2]==='n'||m[2]==='e'){c32(1);b.u8(0x73)}const s=3-(D&3);c32(s);b.u8(0x74);crGet(k);c32(~(1<<s));b.u8(0x71,0x72);set(G.cr+k);return}
  // floats
  case'fmr':fr(X);FR(D);return;case'fneg':fr(X);b.u8(0x9a);FR(D);return;case'fabs':fr(X);b.u8(0x99);FR(D);return;case'fnabs':fr(X);b.u8(0x99,0x9a);FR(D);return;
  case'fadd':case'fadds':fr(A);fr(X);b.u8(0xa0);if(op===59)sgl();FR(D);return;case'fsub':case'fsubs':fr(A);fr(X);b.u8(0xa1);if(op===59)sgl();FR(D);return;case'fmul':case'fmuls':fr(A);fr(Cc);b.u8(0xa2);if(op===59)sgl();FR(D);return;case'fdiv':case'fdivs':fr(A);fr(X);b.u8(0xa3);if(op===59)sgl();FR(D);return;
  case'fmadd':case'fmadds':case'fmsub':case'fmsubs':case'fnmadd':case'fnmadds':case'fnmsub':case'fnmsubs':fr(A);fr(Cc);b.u8(0xa2);fr(X);b.u8(m.includes('add')?0xa0:0xa1);if(m[1]==='n')b.u8(0x9a);if(op===59)sgl();FR(D);return;
  case'fsqrt':case'fsqrts':fr(X);b.u8(0x9f);if(op===59)sgl();FR(D);return;case'fres':case'fress':b.u8(0x44,0,0,0,0,0,0,0xf0,0x3f);fr(X);b.u8(0xa3);sgl();FR(D);return;case'frsqrte':case'frsqrtes':b.u8(0x44,0,0,0,0,0,0,0xf0,0x3f);fr(X);b.u8(0x9f,0xa3);FR(D);return;
  case'fsel':fr(Cc);fr(X);fr(A);b.u8(0x44,0,0,0,0,0,0,0,0,0x66,0x1b);FR(D);return;
  case'frsp':fr(X);sgl();FR(D);return;case'fctiwz':fr(X);b.u8(0xfc,2);x64();b.u8(0xbf);FR(D);return;case'fctiw':fr(X);b.u8(0x9e,0xfc,2);x64();b.u8(0xbf);FR(D);return;
  case'fctidz':fr(X);b.u8(0xfc,6,0xbf);FR(D);return;case'fctid':fr(X);b.u8(0x9e,0xfc,6,0xbf);FR(D);return;case'fcfid':fr(X);b.u8(0xbd,0xb9);FR(D);return;
  case'fcmpu':case'fcmpo':cmp(w>>>23&7,'d',()=>fr(A),()=>fr(X));return;
  case'mffs':get(G.fpscr);x64();b.u8(0xbf);FR(D);return;case'mtfsf':fr(X);b.u8(0xbd,0xa7);set(G.fpscr);return;case'mtfsfi':case'mtfsb0':case'mtfsb1':return;
  }
  if(m&&(m[0]==='v'||m.startsWith('lv')||m.startsWith('stv')||m==='mfvscr'||m==='mtvscr')&&vec(m,w,p))return;
  warn['?'+m]=(warn['?'+m]||0)+1;c32(p);c32(3);b.u8(0x10).u(MF_)}
 const bsw=()=>{const t=tl('t0',I32);b.u8(0x22).u(t);c32(8);b.u8(0x77);c32(0x00ff00ff);b.u8(0x71).u8(0x20).u(t);c32(24);b.u8(0x77);c32(0xff00ff00|0);b.u8(0x71,0x72)},bsh=()=>{const t=tl('t0',I32);b.u8(0x22).u(t);c32(8);b.u8(0x74);c32(0xff00);b.u8(0x71).u8(0x20).u(t);c32(8);b.u8(0x76);c32(255);b.u8(0x71,0x72)};
 const sz=o=>({0x28:4,0x35:4,0x34:4,0x31:1,0x33:2,0x32:2,0x29:8,0x3e:4,0x3c:1,0x3d:2,0x37:8}[o]);
 // ---- emit
 // layout: loop { block*n { br_table } code0 end code1 end ... }
 const back=n>1;const spL=SJ.length?local(I32):0;if(SJ.length)b.u8(0x03,0x40,0x02,0x40,0x1f,0x40,1,0,0,0);if(back){b.u8(0x03,0x40);for(let i=0;i<n;i++)b.u8(0x02,0x40);b.u8(0x20).u(pcL).u8(0x0e).u(n-1);for(let i=0;i<n;i++)b.u(i);b.u8(0x0b)}
 for(ci=0;ci<n;ci++){val.clear();dirty.clear();crL.fill(null,0,8);const E=end(ci);let done=false;
  if(live[ci]){
   // which record-form results are still needed
   const need=[];{let l=lo[ci];for(let p=E-4;p>=L[ci];p-=4){const w=W(p),m=dec(w),o=w>>>26;need[(p-L[ci])>>2]=l;const call=(o===18||o===16||(o===19&&((w>>>1&0x3ff)===16||(w>>>1&0x3ff)===528)))&&w&1;if(call)l=l&EX|EX;const[u,k]=crUD(w,m);l=l&~k|u}}
   for(let p=L[ci];p<E;p+=4){const w=W(p),m=dec(w),o=w>>>26;const nd=need[(p-L[ci])>>2];cur0=!!(nd&1);tailMask=nd;
    if((m==='cmp'||m==='cmpl'||m==='cmpi'||m==='cmpli'||m==='fcmpu'||m==='fcmpo')&&!(nd>>(w>>>23&7)&1))continue;
    if(m==='b'){const t=tgt(p,w);if(w&1){c32(p+4);set(G.lr);flushCr(nd|EX);flush();if(t===SETJMP)b.u8(0x23).u(1).u8(0xa7).u8(0x21).u(spL);callee(t);afterCall()}else{flushCr(nd);flush();jump(t);done=true}}
    else if(m==='bc'){const bo=w>>>21&31,BI=w>>>16&31,t=tgt(p,w);if(w&1){c32(p+4);set(G.lr);for(let k=0;k<8;k++)if(crL[k]&&(nd|EX)>>k&1&&k!==BI>>2)crMat(k);cond(bo,BI);const q=tl('bq',I32);b.u8(0x21).u(q);flushCr(nd|EX);flush();b.u8(0x20).u(q).u8(0x04,0x40);callee(t);b.u8(0x0b);afterCall()}
     else{const kk=BI>>2,fused=!(bo&16)&&crL[kk]&&(BI&3)<3;cond(bo,BI);const q=tl('bq',I32);const lv=nd&~0;const simple=!dirty.size&&!crL.some((c,k)=>c&&lv>>k&1);if(!simple){b.u8(0x21).u(q);flushCr(lv);flush();b.u8(0x20).u(q)}
      if(bi.has(t)&&bi.get(t)>ci)b.u8(0x0d).u(bi.get(t)-ci-1);else{b.u8(0x04,0x40);ifd=1;jump(t);ifd=0;b.u8(0x0b)}}}
    else if(m==='bclr'||m==='bcctr'){const bo=w>>>21&31,BI=w>>>16&31,al=(bo&20)===20,lr=m==='bclr';
     if(w&1){if(lr){get(G.lr);set(G.ctr)}c32(p+4);set(G.lr);if(!al){cond(bo,BI);const q=tl('bq',I32);b.u8(0x21).u(q);flushCr(nd|EX);flush();b.u8(0x20).u(q).u8(0x04,0x40)}else{flushCr(nd|EX);flush()}b.u8(0x23).u(G.ctr);c32(LO);b.u8(0x6b);c32(2);b.u8(0x76).u8(0x11).u(T0).u(0);if(!al)b.u8(0x0b);afterCall()}
     else{if(!al){cond(bo,BI);const q=tl('bq',I32);b.u8(0x21).u(q);flushCr(nd);flush();b.u8(0x20).u(q).u8(0x04,0x40)}else{flushCr(nd);flush()}
      const J=f.jt&&f.jt[p];if(p===LJRET)b.u8(0x08,0);else if(lr)b.u8(0x0f);else if(J){const mn=Math.min(...J),mx=Math.max(...J),k=(mx-mn>>2)+1,s=new Set(J);// every target as a block
        b.u8(0x02,0x40);const X=1+(al?0:1);b.u8(0x23).u(G.ctr);c32(mn);b.u8(0x6b);c32(2);b.u8(0x76);
        // backward targets go through pc
        const any=J.some(t=>bi.get(t)<=ci);if(any){b.u8(0x21).u(tl('jx',I32));for(const t of J)if(bi.get(t)<=ci){b.u8(0x20).u(tl('jx',I32));c32((t-mn)>>2);b.u8(0x46).u8(0x04,0x40);c32(bi.get(t));b.u8(0x21).u(pcL).u8(0x0c).u(n-1-ci+X+1).u8(0x0b)}b.u8(0x20).u(tl('jx',I32))}
        b.u8(0x0e).u(k);for(let q=0;q<k;q++){const t=mn+q*4;b.u(s.has(t)&&bi.get(t)>ci?bi.get(t)-ci-1+X:0)}b.u(0);b.u8(0x0b);c32(p);c32(4);b.u8(0x10).u(MF_).u8(0x00)}
      else{b.u8(0x23).u(G.ctr);c32(LO);b.u8(0x6b);c32(2);b.u8(0x76).u8(0x13).u(T0).u(0)}
      if(!al)b.u8(0x0b);else done=true}}
    else ins(p,w,m)}
   if(!done){flushCr(lo[ci]);flush();if(ci===n-1){const g=F.get(f.e);if(g)b.u8(0x12).u(g.ix);else b.u8(0x0f)}}
  }else b.u8(0x00);
  if(back&&ci<n-1)b.u8(0x0b)}
 if(back)b.u8(0x0b);if(SJ.length){b.u8(0,0x0b,0,0x0b);b.u8(0x23).u(1).u8(0xa7).u8(0x20).u(spL).u8(0x46);b.u8(0x04,0x40);for(const t of SJ){b.u8(0x23).u(G.lr).u8(0x41).s(t).u8(0x46,0x04,0x40).u8(0x41).s(bi.get(t)).u8(0x21).u(pcL).u8(0x0c,2,0x0b)}b.u8(0x0b,0x08,0,0x0b)}
 return fin();
 function fin(){b.u8(0x0b);const h=new Buf(64);const g=[];for(const t of lt){if(g.length&&g[g.length-1][1]===t)g[g.length-1][0]++;else g.push([1,t])}h.u(g.length);for(const[c,t]of g)h.u(c).u8(t);const o=new Buf(h.n+b.n+5);o.u(h.n+b.n).buf(h).buf(b);return o}}
const SETJMP=0x923c68e0,LJRET=0x923c6788;
const vop2=(b,p,n)=>{b.u8(p);b.u(n)};
const mtc=w=>{const c=w>>>12&255;let r=0;for(let k=0;k<8;k++)if(c>>(7-k)&1)r|=1<<k;return r};
const NORC=new Set(['cmp','cmpl','mfcr','mtcrf','mfspr','mtspr','mftb','lwarx','ldarx','stwcx','stdcx','lvx','stvx','lvlx','lvrx','stvlx','stvrx','lvlx','mfmsr','mtmsrd','dcbz','dcbt','sync','eieio']);
const BLK=new Set(fs.readFileSync(__dirname+'/blocking.txt','utf8').split(/\s+/).filter(Boolean));function isBlock(n){return BLK.has(n)}
const H_SAVEY=NI+helpers.length;// yield helper is appended last so that function numbers above stay valid
function build(out,opt={}){
 const codes=[],names=[];const w=new Buf(1<<24);w.u8(0,0x61,0x73,0x6d,1,0,0,0);const sec=(id,f)=>{const s=new Buf(1<<16);f(s);w.u8(id).u(s.n).buf(s)};
 for(const h of helpers)T(h.p,h.r);
 const body=h=>{const b=new Buf(512);h.gen(b);b.u8(0x0b);const l=new Buf(32);l.u(h.loc.length);for(const t of h.loc)l.u(1).u8(t);const o=new Buf(b.n+l.n+5);return o.u(b.n+l.n).buf(l).buf(b)};
 for(const h of helpers)codes.push([T(h.p,h.r),body(h)]);
 for(const f of list){codes.push([T0,gen(f)])}
 // extra functions: call(addr)
 const xs=next;const mk=(p,r,loc,g)=>{codes.push([T(p,r),body({p,r,loc,gen:g})]);return next++};
 const CALL=mk([I32,I32],[],[],b=>b.u8(0x20).u(1).u8(0x10).u(H_REST).u8(0x20).u(0).u8(0x41).s(LO).u8(0x6b).u8(0x41).s(2).u8(0x76).u8(0x11).u(T0).u(0).u8(0x10).u(H_SAVE));
 sec(1,s=>{s.u(types.length);for(const[p,r]of types){s.u8(0x60).u(p.length).u8(...p).u(r.length).u8(...r)}});
 sec(2,s=>{s.u(NI+1);s.str('e').str('mem').u8(2,1).u(PAGES).u(PAGES);for(const i of jsImp)s.str(i.mod).str(i.name).u8(0).u(T(i.p,i.r))});
 sec(3,s=>{s.u(codes.length);for(const c of codes)s.u(c[0])});
 const NT=(HI-LO)>>2;sec(4,s=>s.u(1).u8(0x70,1).u(NT).u(NT));
 sec(13,s=>s.u(1).u8(0).u(T0));
 sec(6,s=>{s.u(NG);for(let g=0;g<NG;g++){const t=gtype(g);s.u8(t,1);if(t===I64)s.u8(0x42,0);else if(t===F64)s.u8(0x44,0,0,0,0,0,0,0,0);else if(t===V){s.u8(0xfd,12);for(let i=0;i<16;i++)s.u8(0)}else s.u8(0x41,0);s.u8(0x0b)}});
 sec(7,s=>{const E=[['call',0,CALL],['ctx_save',0,H_SAVE],['ctx_restore',0,H_REST],['tbl',1,0]];for(const[k,g]of Object.entries({r1:1,r3:3,r4:4,r5:5,r6:6,r7:7,r8:8,r9:9,r10:10,r13:13,lr:G.lr,ctr:G.ctr,cur:G.cur,msr:G.msr}))E.push([k,3,g]);s.u(E.length);for(const[n,k,i]of E)s.str(n).u8(k).u(i)});
 {const run=[];for(const f of list)run.push([(f.a-LO)>>2,f.ix]);sec(9,s=>{s.u(run.length);for(const[o,i]of run)s.u(0).u8(0x41).s(o).u8(0x0b).u(1).u(i)})}
 sec(10,s=>{s.u(codes.length);for(const c of codes)s.buf(c[1])});
 if(opt.names)sec(0,s=>{s.str('name');const n=new Buf(1<<16);const all=[];jsImp.forEach((i,k)=>all.push([k,i.mod+'.'+i.name]));helpers.forEach((h,k)=>all.push([NI+k,h.name]));list.forEach(f=>all.push([f.ix,'f'+f.a.toString(16)]));n.u(all.length);for(const[k,x]of all)n.u(k).str(x);s.u8(1).u(n.n).buf(n)});
 fs.writeFileSync(out,w.out());return{size:w.n,funcs:codes.length,warn}}
// the hint instruction "or r31,r31,r31" lets other threads run
{const ix=H('yield',[],[],[I32],b=>b.u8(0x23).u(G.cur).u8(0x21).u(0).u8(0x10).u(H_SAVE).u8(0x10).u(YIELD).u8(0x20).u(0).u8(0x10).u(H_REST));if(ix!==H_SAVEY)throw 1;next=NI+helpers.length;for(const f of list)f.ix=next++}
module.exports={build,F,list,impIx,jsImp};
if(require.main===module){const t=Date.now();const r=build(process.argv[2]||'port/game.wasm',{names:!process.argv.includes('--strip')});console.log(r,(Date.now()-t)/1000+'s')}

// XMA hardware contexts. The game's own XAudio mixer drives them; compressed packets are matched to the game's
// sound files, whose samples were decoded ahead of time.
function makeXma(files,pcmOf){let X,base=0;const N=320,used=new Uint8Array(N),st=[];for(let i=0;i<N;i++)st.push({en:0,rem:0,f:null,n:0});
const idx=new Map;// first bytes of a packet -> file, packet number
const list=[];for(const[p,d]of files)if(p.endsWith('.xma')){let o=12,db=0,dn=0;while(o+8<=d.length){const n=d[o+4]|d[o+5]<<8|d[o+6]<<16|d[o+7]<<24,t=String.fromCharCode(d[o],d[o+1],d[o+2],d[o+3]);if(t==='data'){db=o+8;dn=n;break}o+=8+n+(n&1)}const np=dn>>11,F={p,name:p.split('\\').pop().slice(0,-4),np,at:new Map,frames:0};
 const bits=(b,n)=>{let v=0;for(let i=0;i<n;i++){const by=d[db+(b>>3)];v=v<<1|by>>>(7-(b&7))&1;b++}return v};
 for(let k=0;k<np;k++){const q=db+k*2048;idx.set(key(j=>d[q+j]),[F,k]);let b=32+((d[q]&3)<<13|d[q+1]<<5|d[q+2]>>>3);while(b<16384){const g=k*16384+b;if(16384-b<15){F.at.set(g,F.frames++);break}const z=bits(g,15);if(!z||z===0x7fff)break;F.at.set(g,F.frames++);if(b+z>16384)break;if(!bits(g+z-1,1))break;b+=z}}list.push(F)}
function key(g){let s='';for(let i=0;i<24;i++)s+=String.fromCharCode(g(i)<<8|g(100+i));return s}
const r=(c,i)=>X.r32(c+4*i),FL=4;
const pk=(a,j)=>X.r8(a+j);
function look(buf){const m=idx.get(key(j=>pk(buf,j)));return m}
const fo=a=>32+((pk(a,0)&3)<<13|pk(a,1)<<5|pk(a,2)>>>3);
function work(id){const s=st[id],c=base+id*64;let w0=r(c,0),w1=r(c,1),w2=r(c,2),w4=r(c,4);const w9=r(c,9);if(!(w1>>>31))return;
 const bc=w0>>>22&31,rd=w9&31;let wr=w0>>>27;if(!bc||rd>=bc||wr>=bc){X.w32(c+4,w1&0x7fffffff);return}
 let v=[w0>>>20&1,w0>>>21&1],cb=w4>>>31,off=w2&0x3ffffff,free=rd===wr?bc:wr<rd?rd-wr:bc-wr+rd;const sdc=Math.max(1,w1>>>20&15),pad=w1>>>24&7,ste=w1>>>29&1,out=r(c,7)|0xa0000000,cnt=[w0&0xfff,w1&0xfff],ptr=[(r(c,5)|0xa0000000)>>>0,(r(c,6)|0xa0000000)>>>0];let wrote=0;
 const swap=()=>{v[cb]=0;cb^=1;off=32};
 while(free>=sdc+pad){if(!s.rem){if(!v[0]&&!v[1])break;if(!v[cb]){swap();if(!v[cb])break}if(off<32)off=32;const pi=off>>>14;if(pi>=cnt[cb]){swap();continue}const a=ptr[cb]+pi*2048;let rel=off&16383;const f0=fo(a);if(rel<f0){rel=f0;off=pi*16384+f0}
   const m=look(a),skip=pk(a,3);let nx=pi+skip+1,F=m&&m[0],fn=m?F.at.get(m[1]*16384+rel):undefined,last=true,nrel=0;if(skip!==255&&fn!==undefined){// still inside this packet?
     let best=16384;const b0=m[1]*16384;let z=0;if(16384-rel>=15){let g=rel;for(let i=0;i<15;i++,g++)z=z<<1|pk(a,g>>3)>>>(7-(g&7))&1;nrel=rel+z;if(nrel<16384&&F.at.has(b0+nrel))last=false}
     s.f=F;s.n=fn;s.rem=4<<ste}
   if(!last)off=pi*16384+nrel;else{let ok=0;for(let k=0;k<2&&v[cb];k++){if(nx<cnt[cb]){while(nx<cnt[cb]){const q=fo(ptr[cb]+nx*2048);if(q<16384){off=nx*16384+q;ok=1;break}nx++}if(ok)break;nx=0}else nx-=cnt[cb];swap()}}
   if(!s.rem)continue}
  const n=Math.min(s.rem,sdc,free),p=pcmOf(s.f.name),ch=ste+1;let q=((4<<ste)-s.rem)*(128/ch)+s.n*512;
  for(let k=0;k<n;k++){const o=out+wr*256;if(!p)X.fill(o,256,0);else for(let i=0;i<128/ch;i++,q++)for(let t=0;t<ch;t++)X.w16(o+(i*ch+t)*2,(p[t]||p[0])[q]||0);wr=(wr+1)%bc}
  s.rem-=n;free-=n;wrote+=n;if(!free)break}
 // publish
 w0=(w0&~0xf8300000|v[0]<<20|v[1]<<21|wr<<27)>>>0;if((wrote&&free<=0)||(!wrote&&wr===rd&&!v[0]&&!v[1]&&!s.rem))w1&=0x7fffffff;X.w32(c+8,(w2&~0x3ffffff|off)>>>0);X.w32(c+16,(w4&0x7fffffff|cb<<31)>>>0);X.w32(c+4,w1>>>0);X.w32(c,w0)}
return{list,ctx(i){if(!used[i])return null;const c=base+i*64;return[0,1,2,3,4,5,6,7,8,9].map(j=>r(c,j)).concat(st[i].rem)},attach(x){X=x;const p=X.pool(N*64,256);base=p;X.w32(0x7fea1800,bs(p&0x1fffffff))},create(){for(let i=0;i<N;i++)if(!used[i]){used[i]=1;X.fill(base+i*64,64,0);st[i]={en:0,rem:0,f:null,n:0};return base+i*64}return 0},release(p){const i=(p&0x1fffffff)-(base&0x1fffffff)>>6;if(i>=0&&i<N)used[i]=0},poll(){},
 mmio(a,v){const g=a&0xffff;if(g>=0x1940&&g<0x1968||g>=0x1a40&&g<0x1a68||g>=0x1a80&&g<0x1aa8){const k=((g&0x3f)>>2)*32;for(let i=0;i<32;i++)if(v>>>i&1&&k+i<N){if(g<0x1968)work(k+i);else if(g>=0x1a80){const c=base+(k+i)*64;st[k+i].rem=0;X.w32(c,r(c,0)&~0xf8300000);X.w32(c+4,r(c,1)&0x7fffffff);X.w32(c+8,r(c,2)&~0x3ffffff|32);X.w32(c+36,r(c,9)&~31)}}}}};
function bs(v){return((v&255)<<24|(v&0xff00)<<8|(v>>>8&0xff00)|v>>>24)>>>0}}
if(typeof module!=='undefined')module.exports={makeXma};

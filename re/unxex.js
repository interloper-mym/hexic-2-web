const fs=require('fs'),cr=require('crypto');const d=fs.readFileSync('x/default.xex'),u=o=>d.readUInt32BE(o);
const sec=u(16),size=u(sec+4),pe=u(8),ffi=0xc30;
const ek=d.subarray(sec+0x150,sec+0x160);
const dec=(k,iv,b)=>{const c=cr.createDecipheriv('aes-128-cbc',k,iv);c.setAutoPadding(false);return Buffer.concat([c.update(b),c.final()])};
const Z=Buffer.alloc(16);
function unpack(rk){const key=dec(Buffer.from(rk,'hex'),Z,ek);let b=d.subarray(pe);b=b.subarray(0,b.length&~15);b=dec(key,Z,b);
 let win=u(ffi+8),bs=u(ffi+12),h=d.subarray(ffi+16,ffi+36),p=0;const ch=[];
 while(bs){const blk=b.subarray(p,p+bs);if(!cr.createHash('sha1').update(blk).digest().equals(h)){console.log('hash bad at',p);return null}
  const n=blk.readUInt32BE(0);h=blk.subarray(4,24);let q=24;for(;;){const l=blk.readUInt16BE(q);q+=2;if(!l)break;ch.push(blk.subarray(q,q+l));q+=l}p+=bs;bs=n}
 return lzx(ch,win)}
function lzx(ch,win){const out=Buffer.alloc(size);let op=0;const slots={0x8000:30,0x10000:32,0x20000:34,0x40000:36,0x80000:38,0x100000:42}[win];
 const EB=[],PB=[];for(let i=0,j=0;i<52;i++){EB[i]=i<4?0:Math.min(17,(i>>1)-1)}for(let i=0,j=0;i<52;i++){PB[i]=j;j+=2**EB[i]}
 let R0=1,R1=1,R2=1,first=true,intel=0,isz=0,btype=0,rem=0,blen=0;const NM=256+slots*8,ML=new Uint8Array(NM),LL=new Uint8Array(249);let MT,LT,AT;
 let B,bp,bb,bn;
 const need=n=>{while(bn<n){const w=bp+1<B.length?B[bp]|B[bp+1]<<8:0;bp+=2;bb=(bb*65536+w);bn+=16}};
 const rd=n=>{if(!n)return 0;if(n>16){const a=rd(n-16);return a*65536+rd(16)}need(n);const s=2**(bn-n),v=Math.floor(bb/s);bb-=v*s;bn-=n;return v};
 const mk=L=>{const cnt=new Array(18).fill(0);for(const l of L)cnt[l]++;cnt[0]=0;const fc=[],off=[],sy=[];let c=0,o=0;for(let l=1;l<=16;l++){fc[l]=c;off[l]=o;o+=cnt[l];c=(c+cnt[l])*2}const nx=off.slice();L.forEach((l,i)=>{if(l)sy[nx[l]++]=i});return{cnt,fc,off,sy}};
 const sym=T=>{let c=0;for(let l=1;l<=16;l++){c=c*2+rd(1);const k=c-T.fc[l];if(k>=0&&k<T.cnt[l])return T.sy[T.off[l]+k]}throw Error('bad code at '+op)};
 const lens=(A,a,z)=>{const P=[];for(let i=0;i<20;i++)P.push(rd(4));const T=mk(P);for(let i=a;i<z;){const s=sym(T);if(s===17){let n=rd(4)+4;while(n--&&i<z)A[i++]=0}else if(s===18){let n=rd(5)+20;while(n--&&i<z)A[i++]=0}else if(s===19){let n=rd(1)+4;const t=sym(T);const v=(A[i]+17-t)%17;while(n--&&i<z)A[i++]=v}else{A[i]=(A[i]+17-s)%17;i++}}};
 let ci=0;
 for(;ci<ch.length&&op<size;ci++){B=ch[ci];bp=0;bb=0;bn=0;
  if(first){intel=rd(1);if(intel)isz=rd(32);first=false}
  const end=Math.min(op+0x8000,size);
  while(op<end){
   if(!rem){if(btype===3&&(blen&1))bp++;btype=rd(3);blen=rem=rd(24);
    if(btype===2){const A=[];for(let i=0;i<8;i++)A.push(rd(3));AT=mk(A)}
    if(btype===1||btype===2){lens(ML,0,256);lens(ML,256,NM);MT=mk(Array.from(ML));lens(LL,0,249);LT=mk(Array.from(LL))}
    else if(btype===3){if(bn===0)need(16);bp-=bn>=16?(bn>>4)*2:0;bn=0;bb=0;const r=()=>{const v=B.readUInt32LE(bp);bp+=4;return v};R0=r();R1=r();R2=r()}
    else throw Error('btype '+btype+' op '+op)}
   if(btype===3){const n=Math.min(rem,end-op);B.copy(out,op,bp,bp+n);bp+=n;op+=n;rem-=n;continue}
   while(rem>0&&op<end){let m=sym(MT);if(m<256){out[op++]=m;rem--;continue}
    m-=256;let L=m&7;if(L===7)L+=sym(LT);L+=2;const s=m>>3;let o;
    if(s===0)o=R0;else if(s===1){o=R1;R1=R0;R0=o}else if(s===2){o=R2;R2=R0;R0=o}
    else{const e=EB[s];if(btype===2&&e>=3)o=PB[s]-2+rd(e-3)*8+sym(AT);else o=PB[s]-2+rd(e);R2=R1;R1=R0;R0=o}
    for(let i=0;i<L;i++){out[op]=out[op-o];op++}rem-=L}}
 }
 console.log('out',op.toString(16),'of',size.toString(16),'chunks',ci,ch.length,'intel',intel);
 return out}
for(const k of['20B185A59D28FDC340583FBB0896BF91','00'.repeat(16)]){const o=unpack(k);if(o){fs.writeFileSync('re/hexic2.pe',o);console.log(o.subarray(0,2)+'');break}}

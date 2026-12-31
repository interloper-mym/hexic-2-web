// Xenos command processor: walks the ring and indirect buffers, keeps the registers, hands draws to a renderer
function makeGpu(B){let X,ring=0,rsz=0,rp=0,wb=0,W=0;const buf=new ArrayBuffer(0x8000*4),reg=new Uint32Array(buf),regf=new Float32Array(buf);
const S={draws:0,swaps:0,skip:0,unk:{}};const fa=new Uint32Array(64),fi=new Uint32Array(64),fn=new Uint32Array(64);let sp=0;// indirect buffer stack: address, index, count
const bs=v=>((v&255)<<24|(v&0xff00)<<8|(v>>>8&0xff00)|v>>>24)>>>0;const sw=(v,e)=>e===1?((v&0xff00ff)<<8|(v>>>8&0xff00ff))>>>0:e===2?bs(v):e===3?(v<<16|v>>>16)>>>0:v>>>0;
const memw=(a,v)=>X.w32(a&0x1ffffffc,bs(sw(v,a&3))),memr=a=>sw(bs(X.r32(a&0x1ffffffc)),a&3);
let ver=0;// version counters let the renderer skip unchanged state
const G={reg,regf,S,cver:new Uint32Array(8),shader:[null,null],attach(x){X=x;G.X=x;B&&B.attach&&B.attach(G,x)},ring(p,l){ring=p&0x1fffffff;rsz=1<<(l+1);rp=0},rptrWB(p){wb=p},stalled:0,poll(){if(!ring)return;W=X.r32(0x7fc80714);if(W>=rsz)W=bs(W);if(rp===W&&!sp)return;let n=0,sw=0;G.stalled=0;while(n++<4e6){if(!sp){if(rp===W)break;const h=X.r32(ring+4*rp),c=need(h);let av=(W-rp+rsz)%rsz;if(av<c+1)break;const st=rp;src=0;rp=(rp+1)%rsz;if(!exec(h,c)){rp=st;G.stalled=1;break}}else{const k=sp-1;if(fi[k]>=fn[k]){sp--;continue}const st=fi[k];src=1;fk=k;const h=X.r32(fa[k]+4*fi[k]++),c=need(h);if(!exec(h,c)){fi[k]=st;G.stalled=1;break}}}if(wb)X.w32(wb,rp);return n>1}};
let src=0,fk=0;const need=h=>{const t=h>>>30;return t===2?0:t===1?2:(h>>>16&0x3fff)+1};
const nx=()=>{if(src)return X.r32(fa[fk]+4*fi[fk]++);const v=X.r32(ring+4*rp);rp=(rp+1)%rsz;return v};
function wreg(i,v){reg[i]=v;if(i>=0x4000)G.cver[i<0x4800?i>>>10&1:i<0x4900?2:3]++;else if(i>=0x578&&i<0x580){if(reg[0x1dc]>>>(i-0x578)&1)X.w32(reg[0x1dd]+4*(i-0x578),v)}else if(i===0x2318||i===0x2324){}}
const seen=new Map;const dirtyIB=()=>{for(let i=0;i<sp;i++)seen.set(fa[i],-1)};const BASE={0:0x4000,1:0x4800,2:0x4900,3:0x4908,4:0x2000};const a=new Uint32Array(0x4001);
G.fetchImm=null;
function exec(h,n){const ty=h>>>30;if(ty===2)return 1;if(ty===0){let r=h&0x7fff;if(h&0x8000){for(let k=0;k<n;k++)wreg(r,nx())}else for(let k=0;k<n;k++)wreg(r++,nx());return 1}if(ty===1){wreg(h&0x7ff,nx());wreg(h>>>11&0x7ff,nx());return 1}
 const op=h>>>8&0x7f;for(let k=0;k<n;k++)a[k]=nx();if(G.trace)G.trace(op,h,a,n);
 if(h&1&&(op===0x54||op===0x58))dirtyIB();if(h&1&&!((G.bm0&G.bs0)|(G.bm1&G.bs1)))return 1;
 switch(op){case 0x3f:case 0x37:{const k=a[0]&0x1fffffff,z=a[1]&0xfffff;if(z>500&&G.skipTiles){if(reg[0x2080]&0x7fff){if(seen.get(k)===z&&(reg[0x2000]&0x3fff)===320){S.skip++;return 1}}else seen.set(k,z)}}if(sp<63){fa[sp]=a[0]&0x1fffffff;fi[sp]=0;fn[sp]=a[1]&0xfffff;sp++}return 1;case 0x10:case 0x26:case 0x48:case 0x5c:case 0x5e:case 0x3b:case 0x5a:return 1;
 case 0x58:dirtyIB();reg[0x21f9]=a[0]&63;memw(a[1],a[0]&0x80000000?G.vblanks|0:a[2]);return 1;case 0x59:case 0x46:reg[0x21f9]=a[0]&63;return 1;case 0x5b:reg[0x21f9]=a[0]&63;B&&B.zpd&&B.zpd(reg);return 1;
 case 0x54:dirtyIB();for(let c=0;c<6;c++)if(a[0]>>>c&1)X.irqNow(1,c);return 1;
 case 0x2d:{const b=BASE[a[0]>>>16&255];let r=b+(a[0]&0x7ff);if(b===0x4000&&n>1){for(let k=1;k<n;k++)reg[r++]=a[k];G.cver[0]++;G.cver[1]++}else for(let k=1;k<n;k++)wreg(r++,a[k]);return 1}case 0x55:{let r=0x2000+(a[0]&0xffff);for(let k=1;k<n;k++)wreg(r++,a[k]);return 1}case 0x56:{let r=a[0]&0xffff;for(let k=1;k<n;k++)wreg(r++,a[k]);return 1}
 case 0x2f:{let r=BASE[a[1]>>>16&255]+(a[1]&0x7ff);const c=a[2]&0xfff;for(let k=0;k<c;k++)wreg(r++,X.r32((a[0]&0x3fffffff)+4*k));return 1}
 case 0x27:{const t=a[0]&3,p=a[0]&0x1ffffffc,sz=a[1]&0xffff;G.shader[t]={k:p+':'+sz,p,sz};G.cver[4+t]++;return 1}case 0x2b:{const t=a[0]&3;const w=a.slice(2,n);let q=0x811c9dc5,q2=5381;for(let i=0;i<w.length;i++){q=Math.imul(q^w[i],0x01000193);q2=Math.imul(q2,33)^w[i]}G.shader[t]={k:'i'+(q>>>0)+'_'+(q2>>>0)+'_'+w.length,w,sz:w.length};G.cver[4+t]++;return 1}
 case 0x21:{const r=a[0]&0x1fff;let v=reg[r];v=(a[0]>>>31?v&reg[a[1]&0x1fff]:v&a[1])>>>0;v=(a[0]>>>30&1?v|reg[a[2]&0x1fff]:v|a[2])>>>0;wreg(r,v);return 1}
 case 0x3e:memw(a[1],reg[a[0]&0x1fff]);return 1;case 0x3d:for(let k=1;k<n;k++)memw(a[0]+4*(k-1),a[k]);return 1;
 case 0x3c:{const v=((a[0]&0x10?memr(a[1]):a[1]===0xa31?0:reg[a[1]&0x1fff])&a[3])>>>0,r=a[2];return[1,v<r,v<=r,v===r,v!==r,v>=r,v>r,1][a[0]&7]?1:0}
 case 0x45:{let v=a[0]&0x10?memr(a[1]):reg[a[1]&0x1fff];v=(v&a[3])>>>0;const r=a[2];if([0,v<r,v<=r,v===r,v!==r,v>=r,v>r,1][a[0]&7]){if(a[0]&0x100)memw(a[4],a[5]);else wreg(a[4]&0x1fff,a[5])}return 1}
 case 0x22:case 0x36:S.draws++;B&&B.draw&&B.draw(op,a,n);return 1;case 0x64:S.swaps++;seen.clear();G.onSwap&&G.onSwap(a[1],a[2],a[3]);B&&B.swap&&B.swap(a[1],a[2],a[3]);return 1;
 case 0x60:G.bm0=a[0];return 1;case 0x61:G.bm1=a[0];return 1;case 0x62:G.bs0=a[0];return 1;case 0x63:G.bs1=a[0];return 1;case 0x50:G.bm1=a[0];G.bm0=a[1];return 1;case 0x51:G.bs1=a[0];G.bs0=a[1];return 1;case 0x23:return 1}
 S.unk[op.toString(16)]=(S.unk[op.toString(16)]||0)+1;return 1}
G.skipTiles=1;G.bm0=G.bs0=0xffffffff;G.bm1=G.bs1=0xffffffff;G.vblanks=0;return G}
if(typeof module!=='undefined')module.exports={makeGpu};

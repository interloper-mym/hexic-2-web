// command processor (no drawing): follows the ring so that the game's fences move
function makeGpu(B){let X,ring=0,rsz=0,rp=0,wb=0;const reg=new Uint32Array(0x8000);const S={draws:0,swaps:0,ops:{},ib:0};
const G={reg,S,dbg:()=>[ring.toString(16),rp,X.r32(0x7fc80714)],attach(x){X=x},ring(p,l){ring=p&0x1fffffff;rsz=1<<(l+1);rp=0},rptrWB(p){wb=p},poll(){if(!ring)return;const wp=X.r32(0x7fc80714);const w=((wp&255)<<24|(wp&0xff00)<<8|(wp>>>8&0xff00)|wp>>>24)>>>0;const W=wp<rsz?wp:w;if(!S.first){S.first=1;console.log('wptr raw',wp.toString(16),'rsz',rsz)}let n=0;while(rp!==W&&n++<1e6){const u=exec(()=>{const v=X.r32(ring+4*rp);rp=(rp+1)%rsz;return v},()=>((W-rp)+rsz)%rsz);if(u===false)break}if(wb)X.w32(wb,rp)}};
let stall=null;
function wreg(i,v){reg[i]=v;if(B&&B.reg)B.reg(i,v)}
const sw=(v,e)=>e===1?((v&0xff00ff)<<8|(v>>>8&0xff00ff))>>>0:e===2?((v&255)<<24|(v&0xff00)<<8|(v>>>8&0xff00)|v>>>24)>>>0:e===3?(v<<16|v>>>16)>>>0:v>>>0;
const bs=v=>((v&255)<<24|(v&0xff00)<<8|(v>>>8&0xff00)|v>>>24)>>>0;const memw=(a,v)=>{if((S.mw=(S.mw||0)+1)<20)console.log('gpu write',a.toString(16),v.toString(16));X.w32(a&0x1ffffffc,bs(sw(v,a&3)))},memr=a=>sw(bs(X.r32(a&0x1ffffffc)),a&3);
function buf(p,n){let i=0;p&=0x1fffffff;while(i<n){if(exec(()=>X.r32(p+4*i++),()=>n-i)===false)return false}}
function exec(nx){const h=nx(),ty=h>>>30;if(ty===0){let r=h&0x7fff;const n=(h>>>16&0x3fff)+1,one=h>>>15&1;for(let k=0;k<n;k++){wreg(r,nx());if(!one)r++}return}if(ty===1){wreg(h&0x7ff,nx());wreg(h>>>11&0x7ff,nx());return}if(ty===2)return;
 const op=h>>>8&0x7f,n=(h>>>16&0x3fff)+1;const a=[];for(let k=0;k<n;k++)a.push(nx());if(G.trace)G.trace(op,h,a);S.ops[op.toString(16)]=(S.ops[op.toString(16)]||0)+1;
 if(h&1&&op!==0x64&&B&&B.pred&&!B.pred())return;
 switch(op){case 0x3f:case 0x37:S.ib++;buf(a[0],a[1]&0xfffff);return;case 0x10:return;
 case 0x58:{const v=a[0]&0x80000000?S.swaps:a[2];memw(a[1],v);return}case 0x5a:return;case 0x59:case 0x46:wreg(0x21f9,a[0]&63);if((a[0]&63)===0x15||n>1){}return;case 0x5b:return;
 case 0x54:for(let c=0;c<6;c++)if(a[0]>>>c&1)X.irq(1);return;
 case 0x2d:{const t=a[0]>>>16&255,ix=a[0]&0x7ff;const base={0:0x4000,1:0x4800,2:0x4900,3:0x4908,4:0x2000}[t];for(let k=1;k<n;k++)wreg(base+ix+k-1,a[k]);return}case 0x55:{for(let k=1;k<n;k++)wreg(0x2000+(a[0]&0xffff)+k-1,a[k]);return}
 case 0x2f:{const t=a[1]>>>16&255,ix=a[1]&0x7ff,c=a[2]&0xfff;const base={0:0x4000,1:0x4800,2:0x4900,3:0x4908,4:0x2000}[t];for(let k=0;k<c;k++)wreg(base+ix+k,X.r32((a[0]&0x3fffffff)+4*k));return}
 case 0x27:case 0x2b:B&&B.shader&&B.shader(op,a);return;case 0x21:{const r=a[0]&0x1fff;let v=reg[r];v=(a[0]>>>31?v&reg[a[1]&0x1fff]:v&a[1])>>>0;v=(a[0]>>>30&1?v|reg[a[2]&0x1fff]:v|a[2])>>>0;wreg(r,v);return}
 case 0x3e:{const v=reg[a[0]&0x1fff];memw(a[1],v);return}case 0x3d:for(let k=1;k<n;k++)memw(a[0]+4*(k-1),a[k]);return;
 case 0x3c:case 0x52:return;case 0x45:{let v=a[0]&0x10?memr(a[1]):reg[a[1]&0x1fff];v=(v&a[3])>>>0;const r=a[2]>>>0;const f=[0,v<r,v<=r,v===r,v!==r,v>=r,v>r,1][a[0]&7];if(f){if(a[0]&0x100)memw(a[4],a[5]);else wreg(a[4]&0x1fff,a[5])}return}
 case 0x22:case 0x36:S.draws++;B&&B.draw&&B.draw(op,a);return;case 0x64:S.swaps++;X.swapped&&X.swapped(a);B&&B.swap&&B.swap(a);return;
 case 0x60:case 0x61:case 0x62:case 0x63:{const m=op===0x60||op===0x61;if(op===0x60)G.bmaskLo=a[0];return}case 0x50:case 0x51:return;case 0x26:case 0x48:case 0x5c:case 0x5e:case 0x3b:return}
 S.unk=(S.unk||'')+' '+op.toString(16)}
return G}
if(typeof module!=='undefined')module.exports={makeGpu};

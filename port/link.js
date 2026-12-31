// Reads the running game's own memory: menu buttons, board, cursor, camera. Used by mouse and debug menu.
function makeLink(GM){const X=GM.X,m=new Uint32Array(X.u8.buffer),fv=new Float32Array(X.u8.buffer),I=a=>(X.M-4-(a&0x1fffffff))>>>2;const r=a=>m[I(a)],w=(a,v)=>{m[I(a)]=v},f=a=>fv[I(a)];
const ok=a=>a>=0x40000000&&a<0x60000000&&!(a&3);const str=a=>{if(!ok(a)&&!(a>=0x92000000&&a<0x92700000))return'';let o='';for(let i=0;i<48;i++){const c=X.r16(a+2*i);if(c<32||c>126)break;o+=String.fromCharCode(c)}return o};
// menus: handle -> object -> chain of classes
const CANVAS=0x9258c780,FOCUS=0x92628c74,TABLE=0x92628da8;const node=h=>{const i=h&0xffff,p=r(TABLE+(i>>>9)*4);if(!h||!ok(p))return 0;const n=r(p+(i&511)*12+4);return ok(n)?r(n+12):0};
const cn=new Map;const cname=c=>{let v=cn.get(c);if(!v){v=ok(c)?str(r(c+4)):'';if(v)cn.set(c,v)}return v};
const chain=h=>{const o=[];for(let n=node(h),k=0;ok(n)&&k<12;n=r(n+4),k++)o.push([cname(r(n+24)),r(n+32)]);return o};
const elem=h=>{const c=chain(h).find(x=>x[0]==='XuiElement');return c&&ok(c[1])?c[1]:0};const focus=()=>elem(r(FOCUS));
const kids=E=>{const o=[];for(let c=r(E+24),n=0;ok(c)&&n<200;c=r(c+32),n++)o.push(c);return o};const shown=E=>r(E+236)&1;
const lit=(E,d=0)=>shown(E)&&(str(r(E+4))==='highlight_graphic'||d<3&&kids(E).some(k=>lit(k,d+1)));
function ui(){const root=elem(r(CANVAS)),scenes=[],ids=[];let list=[];if(!root)return{scenes,list,ids};const go=(E,x,y,a,d)=>{if(!shown(E)||d>9)return;a*=f(E+20);if(!(a>.05))return;x+=f(E+44);y+=f(E+48);const c=chain(r(E)),n=c.map(q=>q[0]);if(!c.length)return;
  if(n.includes('XuiScene')||n[0]==='XuiMessageBox'){scenes.push(n[0]);ids.push(str(r(E+4)));if(/Paus|MessageBox|GameOver/.test(n[0]))list=[]}else if(n.includes('XuiControl')&&n[0]!=='XuiControl'){const q=c.find(z=>z[0]==='XuiControl');const v=kids(E).map(z=>shown(z)?str(r(z+4)):'').filter(Boolean);list.push({E,id:str(r(E+4)),n,x,y,w:f(E+12),h:f(E+16),on:!!(r(q[1]+16)&4),vis:v[0]||'',data:Object.fromEntries(c)})}
  for(const k of kids(E))go(k,x,y,a,d+1)};go(root,0,0,1,0);return{scenes,ids,list:list.filter(b=>b.x+b.w>0&&b.x<1280&&b.w>0)}}
// the board on screen
const VT={0x92006c80:'Marathon',0x920095f8:'Timed',0x92009338:'Survival',0x92002078:'Battle',0x92002188:'Battle',0x92007c50:'Battle'};let bd=0,bNext=0;const good=b=>{const c=r(b+5056),q=r(b+5060);return VT[r(b)]&&c>2&&c<40&&q>2&&q<40&&ok(r(b+5204))&&ok(r(b+5220))};
function board(){if(bd&&good(bd))return bd;const t=performance.now();if(t<bNext)return 0;bNext=t+400;bd=0;spots=null;const lo=I(0x47fffffc),hi=I(0x40000000)+1;for(const v in VT){let i=m.indexOf(+v,lo);while(i>=0&&i<hi){const b=0x40000000+X.M-4-i*4;if(good(b)){bd=b;return b}i=m.indexOf(+v,i+1)}}return 0}
const mode=()=>bd?VT[r(bd)]:'';const P=()=>bd+(mode()==='Battle'?0x26a520+0xf0ba0*(GM.side?GM.side():0):0x269c90),C=()=>P()+16;
const cells=()=>(r(bd+5208)-r(bd+5204))>>7,pos=i=>{const p=r(bd+5220)+16*i;return[f(p),f(p+4)]},cell=i=>bd+19152+16*i,piece=i=>r(cell(i));
const kind=p=>{if(!ok(p))return 0;const c=r(r(r(p)+60));return(c>>>16)===0x3860?c&0xffff:-1};
let bcam=0;const CAMS={Battle:0x920079ec,Timed:0x92009794};// these two keep their camera in an object of its own
const camOf=()=>{const c=r(bd+14068);if(ok(c))return c;const vt=CAMS[mode()];if(!vt)return 0;if(bcam&&r(bcam)===vt)return bcam;const i=m.indexOf(vt,I(0x47fffffc));bcam=i>=0&&i<=I(0x40000000)?0x40000000+X.M-4-i*4:0;return bcam};
const mats=()=>{const c=camOf();if(!c)return null;const t=[16,80,144].map(o=>{const z=[];for(let i=0;i<16;i++)z.push(f(c+o+4*i));return z});t.dx=f(bd+14080);t.dy=f(bd+14084);return t};
const proj=(M,x,y)=>{let v=[x+(M.dx||0),y+(M.dy||0),0,1];for(const q of M)v=[0,1,2,3].map(j=>v[0]*q[j]+v[1]*q[4+j]+v[2]*q[8+j]+v[3]*q[12+j]);return[(v[0]/v[3]+1)*640,(1-v[1]/v[3])*360]};
let spots=null,spFor='';// every place where three pieces meet: asks the game's own grid function
function allSpots(){const lim=[20,24,32,36].map(o=>r(P()+o)|0),key=bd+':'+lim;if(spots&&spFor===key)return spots;const l=[],out=X.scratch();for(let row=lim[2];row<=lim[3];row++)for(let col=lim[0];col<=lim[1];col++){X.call(0x920a8650,[bd+5056,col,row,out]);const t=[r(out)|0,r(out+4)|0,r(out+8)|0];if(t.some(i=>i<0||i>=cells()))continue;const q=t.map(pos);l.push({col,row,t,x:(q[0][0]+q[1][0]+q[2][0])/3,y:(q[0][1]+q[1][1]+q[2][1])/3})}spots=l;spFor=key;return l}
const SPIN=[6,7,8,9];// kinds that turn around their own middle
function near(x,y){const M=mats();if(!M)return null;let c=-1,cd=1e9;const n=cells();for(let i=0;i<n;i++){const q=proj(M,...pos(i)),d=Math.hypot(q[0]-x,q[1]-y);if(d<cd){cd=d;c=i}}const a=proj(M,0,0),u=proj(M,0,1),R=Math.abs(a[1]-u[1]);if(cd>R*1.6)return null;let s=null,sd=1e9;for(const q of allSpots()){const z=proj(M,q.x,q.y),d=Math.hypot(z[0]-x,z[1]-y);if(d<sd){sd=d;s=q}}return{cell:c,cd:cd/R,spot:sd<R*1.7?s:null}}
const st=()=>r(bd+24160);const playing=()=>board()&&st()===1;
function point(x,y){if(!board())return null;const n=near(x,y);if(!n)return null;const c=C();if(editing()){w(bd+0x11698,n.cell);return n}if(SPIN.includes(kind(piece(n.cell)))&&n.cd<.55){const M=mats();let t=null,d=1e9;for(const q of allSpots())if(q.t.includes(n.cell)){const z=proj(M,q.x,q.y),e=Math.hypot(z[0]-x,z[1]-y);if(e<d){d=e;t=q}}if(t){w(c,t.col);w(c+12,t.row);w(c+24,n.cell);return n}}if(!n.spot)return null;if((r(c)!==n.spot.col||r(c+12)!==n.spot.row||r(c+24)!==0xffffffff)){w(c,n.spot.col);w(c+12,n.spot.row);w(c+24,0xffffffff)}return n}
const inner=i=>{const p=pos(i);let k=0;for(const s of allSpots())if(s.t.includes(i))k++;return k===6};
const editing=()=>bd&&r(bd+0x11694)!==0;const setEdit=(on,c)=>{if(!board())return;if(on){w(bd+0x11690,1);if(c!==undefined)w(bd+0x11698,c);if(!r(bd+0x11694))w(bd+0x11694,1)}else w(bd+0x11694,0)};
const cluster=()=>{const c=C();if((r(c+24)|0)>=0)return[r(c+24)];const s=allSpots().find(q=>q.col===r(c)&&q.row===r(c+12));return s?s.t:[]};
return{r,w,f,ok,str,ui,lit,focus,elem,kids,board,mode,P,C,cells,pos,cell,piece,kind,mats,proj,allSpots,near,point,playing,inner,state:st,editing,setEdit,cluster,score:()=>r(P()+564),setScore:v=>w(P()+564,v),get bd(){return bd},level:()=>r(bd+5024)+1,combos:()=>r(bd+0x269f48),setCombos:v=>w(bd+0x269f48,v),end:()=>w(bd+24160,4),editOn:()=>r(bd+0x11694)}}

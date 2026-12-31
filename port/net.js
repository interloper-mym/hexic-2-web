// Online battle: stands in for Xbox Live. The game's own session and network code runs on top of this.
// Players find each other over a Supabase channel, then talk straight to each other (WebRTC data channel, no resend: the game does its own).
function makeNet(opt){let X;const log=s=>opt.log&&opt.log('net '+s);const hx=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');const un=s=>Uint8Array.from(s.match(/../g)||[],h=>parseInt(h,16));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));const ME=hx(rnd(6));// a new random machine id every time the page opens
const N={me:ME,room:'',on:false,state:'off',ping:0,peers:new Map,onState:null};const say=(s)=>{N.state=s;N.onState&&N.onState(s)};
// ---- finder channel
let ws=null,topic='',ref=1,beat=null,opening=null;const waits=new Set;
const chan=()=>'realtime:hexic2v1-'+(N.room&&ctx[0x800a]!==0?'room-'+N.room:'open');
function close(){clearInterval(beat);if(ws){const w=ws;ws=null;w.onclose=w.onmessage=w.onerror=null;try{w.close()}catch(e){}}topic='';opening=null}
async function open(){if(opt.gate&&!await opt.gate())throw Error('Online play is off.');return open_()}
function open_(){const t=chan();if(ws&&topic===t&&ws.readyState===1&&!opening)return Promise.resolve();if(opening&&topic===t)return opening;close();topic=t;
 return opening=new Promise((ok,no)=>{const w=ws=new WebSocket(opt.url.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(opt.key)+'&vsn=1.0.0'),j=String(++ref);const bad=e=>{if(ws===w)close();no(Error(e))};const to=setTimeout(()=>bad('Could not reach the online service.'),9000);
  w.onopen=()=>w.send(JSON.stringify({topic:t,event:'phx_join',ref:j,join_ref:j,payload:{config:{broadcast:{self:false,ack:false},presence:{key:''},private:false}}}));
  w.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}if(m.event==='phx_reply'&&m.ref===j){clearTimeout(to);if(m.payload.status!=='ok')return bad('The online service said no.');opening=null;ok();return}if(m.event==='broadcast'&&m.payload&&m.payload.event==='h')try{onMsg(m.payload.payload)}catch(x){log('bad message '+x)}else if((m.event==='phx_error'||m.event==='phx_close')&&m.topic===t){bad('The online service closed.');again()}};
  w.onerror=()=>bad('Could not reach the online service.');w.onclose=()=>{clearTimeout(to);bad('The online service closed.');again()};
  beat=setInterval(()=>w.readyState===1&&w.send(JSON.stringify({topic:'phoenix',event:'heartbeat',ref:String(++ref),payload:{}})),25000);w.join=j})}
let retry=null;const again=()=>{clearTimeout(retry);if(hosting()||[...N.peers.values()].some(p=>p.st===1))retry=setTimeout(()=>open().catch(again),2000)};
const cast=m=>{m.f=ME;if(ws&&ws.readyState===1)ws.send(JSON.stringify({topic,event:'broadcast',ref:String(++ref),join_ref:ws.join,payload:{type:'broadcast',event:'h',payload:m}}))};
// ---- sessions
const sess=new Map,known=new Map;let ctx={},props={},qdata='';const hosting=()=>[...sess.values()].find(s=>s.host&&!s.started&&!s.dead);
const filled=s=>s.members.size;const advert=s=>({t:'host',info:s.info,nonce:s.nonce,flags:s.flags,pub:s.pub,priv:s.priv,n:filled(s),ctx,props,q:qdata});
const isId=(s,n)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]*$/.test(s);
function onMsg(m){if(!m||!isId(m.f,12)||m.f===ME)return;if(m.to&&m.to!==ME)return;
 if(m.t==='find'){for(const w of waits)w.rival(m.f);const s=hosting();if(s&&filled(s)<s.pub+s.priv&&m.v===1)cast({...advert(s),to:m.f});return}
 if(m.t==='host'){if(!isId(m.info,120)||!isId(m.nonce,16)||m.info.slice(16+20,16+32)!==m.f)return;const h={f:m.f,info:m.info,nonce:m.nonce,flags:m.flags>>>0,pub:Math.min(8,m.pub>>>0),priv:Math.min(8,m.priv>>>0),n:Math.min(8,m.n>>>0),ctx:clean(m.ctx),props:clean(m.props),q:isId(m.q,(m.q||'').length)&&m.q.length<=1024?m.q:'',t:Date.now()};known.set(m.info.slice(0,16),h);for(const w of waits)w.hit(h);return}
 if(m.t==='sig'&&m.d&&typeof m.d==='object')signal(m.f,m.d)}
const clean=o=>{const r={};if(o&&typeof o==='object')for(const k of Object.keys(o).slice(0,24)){const id=k>>>0,v=o[k];if(typeof v==='number')r[id]=v>>>0;else if(Array.isArray(v)&&v.length===2&&isId(v[1],16))r[id]=[v[0]&255,v[1]]}return r};
// two people looking at once must not both end up waiting: the one with the smaller id waits longer for the other to open a room
async function find(ok){await open();const hits=new Map;let rival=false;return new Promise(done=>{const w={hit(h){if(ok(h)){hits.set(h.f,h);clearTimeout(q);q=setTimeout(fin,250)}},rival(f){if(ME<f&&!rival){rival=true;clearTimeout(q);q=setTimeout(fin,7000)}}};const fin=()=>{clearInterval(i);clearTimeout(q);waits.delete(w);done([...hits.values()])};const ask=()=>cast({t:'find',v:1});waits.add(w);ask();const i=setInterval(ask,600);let q=setTimeout(fin,2200)})}
// ---- peers
const addrOf=new Map;let nextIp=0x0a000002;
const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
function peer(id){let p=N.peers.get(id);if(p)return p;p={id,ip:nextIp++,st:0,pc:null,dc:null,out:[],xn:null,kid:null,cand:[]};N.peers.set(id,p);addrOf.set(p.ip,p);return p}
function drop(p,st=3){if(p.st===st&&!p.pc)return;p.st=st;clearTimeout(p.to);clearInterval(p.pg);const pc=p.pc;p.pc=p.dc=null;p.out=[];p.cand=[];if(pc)try{pc.close()}catch(e){}say(st===3?'lost':'idle');log('peer '+p.id+' down')}
const sig=(p,d)=>cast({t:'sig',to:p.id,d});
function mkPc(p){const pc=p.pc=new RTCPeerConnection({iceServers:ICE});p.st=1;say('linking');clearTimeout(p.to);p.to=setTimeout(()=>{if(p.st===1)drop(p)},20000);pc.onicecandidate=e=>{if(e.candidate&&p.pc===pc)sig(p,{c:e.candidate.toJSON()})};pc.onconnectionstatechange=()=>{if(p.pc!==pc)return;log('link '+pc.connectionState);if(pc.connectionState==='failed'||pc.connectionState==='closed')drop(p)};
 const dc=p.dc=pc.createDataChannel('g',{negotiated:true,id:1,ordered:false,maxRetransmits:0});dc.binaryType='arraybuffer';dc.onopen=()=>{if(p.pc!==pc)return;p.st=2;clearTimeout(p.to);say('linked');log('link open');for(const b of p.out)dc.send(b);p.out=[];p.last=performance.now();p.pg=setInterval(()=>{const t=performance.now();if(t-p.last>12000)return drop(p);if(dc.readyState==='open'){const b=new Uint8Array(9);b[0]=255;new DataView(b.buffer).setFloat64(1,t);dc.send(b)}},1000)};dc.onclose=()=>{if(p.pc===pc)drop(p)};const ic=pc.createDataChannel('i',{negotiated:true,id:2});ic.onopen=()=>{try{ic.send(JSON.stringify(opt.card()))}catch(e){}};ic.onmessage=e=>{if(p.pc!==pc||p.card||typeof e.data!=='string'||e.data.length>16000)return;try{const m=JSON.parse(e.data);p.card={name:String(m.name||'Player').replace(/[^\x20-\x7e]/g,'').slice(0,15),xuid:isId(m.xuid,m.xuid.length)?m.xuid:'',pic:typeof m.pic==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(m.pic)?m.pic:''};opt.onCard&&opt.onCard(p.card)}catch(x){}};dc.onmessage=e=>{if(p.pc===pc)recv(p,new Uint8Array(e.data))};return pc}
async function link(p){if(p.st===1||p.st===2)return;const pc=mkPc(p);try{await open();const o=await pc.createOffer();await pc.setLocalDescription(o);sig(p,{o:o.sdp})}catch(e){log('link error '+e);if(p.pc===pc)drop(p)}}
async function signal(f,d){let p=N.peers.get(f);try{
 if(typeof d.o==='string'){if(!hosting()&&!(p&&p.st===1))return;p=peer(f);if(p.st===1&&p.pc&&p.pc.signalingState==='have-local-offer'&&ME<f)return;if(p.pc){const o=p.pc,k=p.out;p.pc=null;clearInterval(p.pg);o.close();p.out=k}const pc=mkPc(p);await pc.setRemoteDescription({type:'offer',sdp:d.o});await pc.setLocalDescription(await pc.createAnswer());sig(p,{a:pc.localDescription.sdp});await flush(p);return}
 if(!p||!p.pc)return;if(typeof d.a==='string'){await p.pc.setRemoteDescription({type:'answer',sdp:d.a});await flush(p)}else if(d.c){if(p.pc.remoteDescription)await p.pc.addIceCandidate(d.c);else if(p.cand.length<64)p.cand.push(d.c)}}catch(e){log('signal '+e)}}
const flush=async p=>{const l=p.cand;p.cand=[];for(const c of l)await p.pc.addIceCandidate(c).catch(()=>{})};
// ---- sockets. On the wire: kind 1, from port, to port, data
const socks=new Map;let nextS=1,err=0;const fail=e=>{err=e;return -1};
function recv(p,b){p.last=performance.now();if(b[0]===255&&b.length===9){b[0]=254;p.dc.send(b);return}if(b[0]===254&&b.length===9){const t=performance.now()-new DataView(b.buffer,b.byteOffset).getFloat64(1);if(t>=0&&t<20000)N.ping=p.rtt=p.rtt?p.rtt*.7+t*.3:t;return}
 if(b[0]!==1||b.length<5)return;const sp=b[1]<<8|b[2],dp=b[3]<<8|b[4];for(const s of socks.values())if(s.port===dp){if(s.q.length<512){s.q.push({ip:p.ip,port:sp,d:b.subarray(5)});N.rx++}X.wake();return}}
N.rx=N.tx=0;
const xnaddr=(p,id,ip)=>{X.fill(p,36,0);X.w32(p,ip);X.w32(p+4,ip);X.w16(p+8,1000);put(p+10,id);put(p+16,id)};// 36 bytes: address, online address, port, machine, online id
const put=(p,h)=>un(h).forEach((v,i)=>X.w8(p+i,v));const take=(p,n)=>{let s='';for(let i=0;i<n;i++)s+=X.r8(p+i).toString(16).padStart(2,'0');return s};
const K=N.calls={
'xam.75':()=>0x23,'xam.73':(c,p)=>{xnaddr(p,ME,0x0a000001);return 0x62},'xam.66':(c,ip)=>{const p=addrOf.get(ip>>>0);return p?p.st:0},
'xam.57':(c,xa,kid,out)=>{const id=take(xa+10,6);if(id===ME){X.w32(out,0x0a000001);return 0}const p=peer(id);p.kid=take(kid,8);p.xn=take(xa,36);if(p.st===3)p.st=0;X.w32(out,p.ip);link(p);return 0},
'xam.60':(c,ip,xa,kid)=>{const p=addrOf.get(ip>>>0);if(!p)return 10022;if(xa)xnaddr(xa,p.id,p.ip);if(kid){const s=[...sess.values()].find(s=>!s.dead);put(kid,s?s.info.slice(0,16):p.kid||'0'.repeat(16))}return 0},
'xam.63':(c,ip)=>{const p=addrOf.get(ip>>>0);if(p){setTimeout(()=>{if(p.gone)drop(p,0)},400);p.gone=true}return 0},
'xam.69':(c,kid,pb,cb,bps,fl)=>{if(fl&4)qdata=pb&&cb?take(pb,Math.min(cb,512)):'';return 0},
'xam.70':(c,n,xa,kids,keys,ci,ai,as,sp)=>{const pp=X.r32(sp+116),ev=X.r32(sp+108);const q=X.pool(8+24*Math.max(1,n)+n*512);X.fill(q,8+24*Math.max(1,n),0);X.w32(q,n);for(let i=0;i<n;i++){const e=q+8+24*i,h=known.get(take(X.r32(kids+4*i),8)),d=h?h.q:'',b=q+8+24*n+512*i;X.w8(e,h?1|2|(d?8:0):1);X.w16(e+2,8);X.w16(e+4,h?8:0);if(d){X.w16(e+6,d.length/2);put(b,d);X.w32(e+8,b)}X.w16(e+12,40);X.w16(e+14,45);X.w32(e+16,512000);X.w32(e+20,512000)}X.w32(pp,q);return 0},'xam.72':()=>0,
'xam.3':(c,af,ty,pr)=>{const s={h:0x7e000000+nextS++*4,ty,pr,port:0,q:[]};socks.set(s.h,s);log('socket '+ty+' '+pr);return s.h},
'xam.4':(c,s)=>{socks.delete(s>>>0);return 0},'xam.6':()=>0,'xam.7':()=>0,
'xam.11':(c,s,a)=>{const k=socks.get(s>>>0);if(!k)return fail(10038);k.port=X.r16(a+2)||(3000+nextS);log('bind '+k.port);return 0},
'xam.24':(c,s,b,l,f,to)=>{const k=socks.get(s>>>0);if(!k)return fail(10038);const p=addrOf.get(X.r32(to+4)),port=X.r16(to+2);if(!p)return l;p.gone=false;if(!p.pc){if(p.st===0)link(p);if(!p.pc)return l}const o=new Uint8Array(5+l);o[0]=1;o[1]=k.port>>8;o[2]=k.port;o[3]=port>>8;o[4]=port;for(let i=0;i<l;i++)o[5+i]=X.r8(b+i);N.tx++;if(p.st===2){if(p.dc.bufferedAmount<262144)try{p.dc.send(o)}catch(e){}}else if(p.out.length<64)p.out.push(o);return l},
'xam.20':(c,s,b,l,f,fr)=>{const k=socks.get(s>>>0);if(!k)return fail(10038);const m=k.q.shift();if(!m)return fail(10035);const n=Math.min(l,m.d.length);for(let i=0;i<n;i++)X.w8(b+i,m.d[i]);if(fr){X.fill(fr,16,0);X.w16(fr,2);X.w16(fr+2,m.port);X.w32(fr+4,m.ip)}return n},
'xam.18':(c,s,b,l)=>K['xam.20'](c,s,b,l,0,0),'xam.27':()=>err};
// ---- Xbox Live messages
const newInfo=()=>{const a=ME;return hx(rnd(8)).replace(/^../,'ae')+'0a0000010a00000103e8'+a+a+'0'.repeat(28)+hx(rnd(16))};
N.xgi=(app,msg,b,len)=>{if(app!==0xfb)return;const o=X.r32(b),s=sess.get(o);
 switch(msg){
 case 0xb0006:ctx[X.r32(b+16)]=X.r32(b+20);return 0;
 case 0xb0007:{const id=X.r32(b+16),n=X.r32(b+20),p=X.r32(b+24);props[id]=[id>>>28,take(p,Math.min(8,n)).padEnd(16,'0')];return 0}
 case 0xb0010:{const fl=X.r32(b+4),ip=X.r32(b+20),np=X.r32(b+24);const S={o,flags:fl,host:!!(fl&1),pub:X.r32(b+8),priv:X.r32(b+12),members:new Set,started:false};if(S.host){S.info=newInfo();S.nonce=hx(rnd(8));put(ip,S.info);put(np,S.nonce);sess.set(o,S);log('host '+S.info.slice(0,16)+' flags '+fl.toString(16)+' slots '+S.pub+'+'+S.priv);open().then(()=>cast(advert(S))).catch(e=>opt.note&&opt.note(e.message));say('waiting')}else{S.info=take(ip,60);const h=known.get(S.info.slice(0,16));S.nonce=h?h.nonce:'0'.repeat(16);put(np,S.nonce);sess.set(o,S);log('join session '+S.info.slice(0,16)+' flags '+fl.toString(16))}return 0}
 case 0xb0011:if(s){s.dead=true;sess.delete(o);log('session closed');if(!sess.size)say('idle')}return 0;
 case 0xb0012:case 0xb0013:{const n=X.r32(b+4),xp=X.r32(b+8),up=X.r32(b+12);for(let i=0;s&&i<n;i++){const id=xp?X.r64(xp+8*i).toString(16):opt.xuid.toString(16);msg===0xb0012?s.members.add(id):s.members.delete(id)}log((msg===0xb0012?'member in ':'member out ')+(s?s.members.size:'?'));return 0}
 case 0xb0014:if(s)s.started=true;log('match start');return 0;case 0xb0015:if(s)s.started=false;log('match end');return 0;
 case 0xb0018:if(s){s.flags=X.r32(b+4);s.pub=X.r32(b+8);s.priv=X.r32(b+12)}return 0;
 case 0xb001a:{const r=X.r32(b+24),all=s?[...s.members]:[],mine=opt.xuid.toString(16),oth=[...N.peers.values()].find(p=>p.st===2),ms=all.map(x=>x===mine?ME:oth?oth.id:'0'.repeat(12));X.w32(r,ms.length);X.w32(r+4,r+8);ms.forEach((id,i)=>{const e=r+8+24*i,u=r+8+24*ms.length+8*i;put(e,'fa00'+id);X.w32(e+8,1);X.w32(e+12,1);X.w32(e+16,u);X.w64(u,BigInt('0x'+all[i]))});log('arbitration '+ms.length);return 0}
 case 0xb001c:{const max=X.r32(b+8),np=X.r16(b+12),nc=X.r16(b+14),pp=X.r32(b+16),cp=X.r32(b+20),sz=X.r32(b+24),out=X.r32(b+28);const want={};for(let i=0;i<nc;i++)want[X.r32(cp+8*i)]=X.r32(cp+8*i+4);const pq=[];for(let i=0;i<np;i++)pq.push(X.r32(pp+24*i).toString(16)+'='+take(pp+24*i+8,16));log('search '+X.r32(b)+' '+Object.entries(want).map(([k,v])=>(+k).toString(16)+'='+v)+' '+pq);say('searching');
  const ok=h=>h.n<h.pub+h.priv&&(!(0x800a in want)||!(0x800a in h.ctx)||want[0x800a]===h.ctx[0x800a]);
  return{wait:find(ok).catch(e=>{opt.note&&opt.note(e.message);return[]}).then(l=>()=>{let k=0,end=out+sz;X.w32(out,0);X.w32(out+4,out+8);const L=l.slice(0,max);let q=out+8+92*L.length;for(const h of L){const e=out+8+92*k,cs=Object.entries(h.ctx),ps=Object.entries(h.props);if(e+92>end||q+8*cs.length+24*ps.length+8>end){log('search block small');break}put(e,h.info);X.w32(e+60,Math.max(0,h.pub-h.n));X.w32(e+64,h.priv);X.w32(e+68,Math.min(h.n,h.pub));X.w32(e+72,0);q=(q+7)&~7;X.w32(e+76,ps.length);X.w32(e+80,cs.length);X.w32(e+84,q);for(const[id,v]of ps){X.fill(q,24,0);X.w32(q,+id);X.w8(q+8,v[0]);put(q+16,v[1]);q+=24}X.w32(e+88,q);for(const[id,v]of cs){X.w32(q,+id);X.w32(q+4,v);q+=8}k++}X.w32(out,k);log('found '+k);say(k?'found':'idle');return 0})}}
 case 0xb001e:{const ip=X.r32(b+4);if(s){s.host=true;s.info=newInfo();put(ip,s.info)}log('host moved');return 0}}
};
N.attach=x=>{X=x};N.setRoom=r=>{r=String(r||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);if(r===N.room)return;N.room=r;known.clear();close()};
N.code=()=>[...rnd(6)].map(v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v&31]).join('');// no 0 O 1 I: easy to read out
N.side=()=>{const s=[...sess.values()][0];return s&&!s.host?1:0};N.linked=()=>[...N.peers.values()].find(p=>p.st===2);N.inMatch=()=>sess.size>0;
N.busy=()=>sess.size>0||waits.size>0||[...N.peers.values()].some(p=>p.st===1||p.st===2);N.sess=sess;N.known=known;N.ctx=ctx;
return N}
if(typeof module!=='undefined')module.exports={makeNet};

const R=[];const st=()=>(Date.now()/1000%1000|0)+' '+sc()+' '+NET.state+' ping '+NET.ping.toFixed(1)+' tx '+NET.tx+' rx '+NET.rx;
const bd=()=>{if(!LINK.board())return 'noboard';let s='';for(let i=0;i<150;i++){const p=LINK.piece(i);s+=p?((k,c)=>k===1?'abcdefgh'[c]||'?':String(k))(LINK.kind(p),LINK.r(p+896)):'.'}return s};
const until=async(f,ms)=>{const t=performance.now();while(!f()&&performance.now()-t<ms)await W(100);return !!f()};
const lobbyTo=async(me)=>{R.push('full '+await until(()=>NET.state==='linked',30000));await W(2500);await tap('a');R.push(st());R.push('started '+await until(()=>LINK.board()&&LINK.state()===1&&/MultiPlayerScene/.test(sc()),20000));await SHOT(me+'_1')};
const at=async s=>{while(Date.now()/1000%30<s||Date.now()/1000%30>s+1.5)await W(20)};

// test driver, loaded by hand from the browser
window.W=ms=>new Promise(r=>setTimeout(r,ms));window.tap=async(k,ms=100,p=0)=>{GM.input.press(p,k,1);await W(ms);GM.input.press(p,k,0);await W(250)};
window.menu=async()=>{while(document.querySelector('#l-p').hidden)await W(100);window.LOG=[];document.querySelector('#l-p').click();while(!window.GM)await W(50);while(GM.B.st.frame<60)await W(50);let n=0;while(presence!==3&&n++<40){await tap('start');await W(600)}await W(2000)};
window.single=async(m,d=0)=>{await tap('a');await W(1500);for(let i=0;i<m;i++)await tap('down');await W(200);await tap('a');await W(1600);for(let i=0;i<d;i++)await tap('down');await tap('a');await W(4500);await tap('a');await W(2500)};
// real mouse events through the page
window.pt=(x,y)=>{const r=document.querySelector('#c').getBoundingClientRect();return{clientX:r.left+x/1280*r.width,clientY:r.top+y/720*r.height,pointerType:'mouse',bubbles:true,pointerId:1}};
window.mv=async(x,y,ms=350)=>{document.querySelector('#c').dispatchEvent(new PointerEvent('pointermove',pt(x,y)));await W(ms)};
window.ck=async(x,y,button=0,ms=1500)=>{await mv(x,y,120);document.querySelector('#c').dispatchEvent(new PointerEvent('pointerdown',{...pt(x,y),button}));await W(ms)};
window.sc=()=>LINK.ui().scenes.join();window.btn=id=>{const b=LINK.ui().list.find(b=>b.id===id);return b?[b.x+b.w/2,b.y+b.h/2]:[0,0]};window.foc=()=>{const q=LINK.focus();return q?LINK.str(LINK.r(q+4)):''};

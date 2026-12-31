// PowerPC (Xbox 360) decoder: word -> mnemonic
const VX={0:'vaddubm',64:'vadduhm',128:'vadduwm',384:'vaddcuw',512:'vaddubs',576:'vadduhs',640:'vadduws',768:'vaddsbs',832:'vaddshs',896:'vaddsws',1024:'vsububm',1088:'vsubuhm',1152:'vsubuwm',1408:'vsubcuw',1536:'vsububs',1600:'vsubuhs',1664:'vsubuws',1792:'vsubsbs',1856:'vsubshs',1920:'vsubsws',
2:'vmaxub',66:'vmaxuh',130:'vmaxuw',258:'vmaxsb',322:'vmaxsh',386:'vmaxsw',514:'vminub',578:'vminuh',642:'vminuw',770:'vminsb',834:'vminsh',898:'vminsw',1026:'vavgub',1090:'vavguh',1154:'vavguw',1282:'vavgsb',1346:'vavgsh',1410:'vavgsw',
4:'vrlb',68:'vrlh',132:'vrlw',260:'vslb',324:'vslh',388:'vslw',452:'vsl',516:'vsrb',580:'vsrh',644:'vsrw',708:'vsr',772:'vsrab',836:'vsrah',900:'vsraw',1028:'vand',1092:'vandc',1156:'vor',1220:'vxor',1284:'vnor',1540:'mfvscr',1604:'mtvscr',
8:'vmuloub',72:'vmulouh',264:'vmulosb',328:'vmulosh',520:'vmuleub',584:'vmuleuh',776:'vmulesb',840:'vmulesh',1544:'vsum4ubs',1608:'vsum4shs',1672:'vsum2sws',1800:'vsum4sbs',1928:'vsumsws',
10:'vaddfp',74:'vsubfp',266:'vrefp',330:'vrsqrtefp',394:'vexptefp',458:'vlogefp',522:'vrfin',586:'vrfiz',650:'vrfip',714:'vrfim',778:'vcfux',842:'vcfsx',906:'vctuxs',970:'vctsxs',1034:'vmaxfp',1098:'vminfp',
12:'vmrghb',76:'vmrghh',140:'vmrghw',268:'vmrglb',332:'vmrglh',396:'vmrglw',524:'vspltb',588:'vsplth',652:'vspltw',780:'vspltisb',844:'vspltish',908:'vspltisw',1036:'vslo',1100:'vsro',
14:'vpkuhum',78:'vpkuwum',142:'vpkuhus',206:'vpkuwus',270:'vpkshus',334:'vpkswus',398:'vpkshss',462:'vpkswss',526:'vupkhsb',590:'vupkhsh',654:'vupklsb',718:'vupklsh',782:'vpkpx',846:'vupkhpx',974:'vupklpx'};
const VCMP={6:'vcmpequb',70:'vcmpequh',134:'vcmpequw',198:'vcmpeqfp',454:'vcmpgefp',518:'vcmpgtub',582:'vcmpgtuh',646:'vcmpgtuw',710:'vcmpgtfp',774:'vcmpgtsb',838:'vcmpgtsh',902:'vcmpgtsw',966:'vcmpbfp'};
const VA={32:'vmhaddshs',33:'vmhraddshs',34:'vmladduhm',36:'vmsumubm',37:'vmsummbm',38:'vmsumuhm',39:'vmsumuhs',40:'vmsumshm',41:'vmsumshs',42:'vsel',43:'vperm',44:'vsldoi',46:'vmaddfp',47:'vnmsubfp'};
const V1={3:'lvsl',67:'lvsr',131:'lvewx',195:'lvx',387:'stvewx',451:'stvx',707:'lvx',963:'stvx',1027:'lvlx',1091:'lvrx',1283:'stvlx',1347:'stvrx',1539:'lvlx',1603:'lvrx',1795:'stvlx',1859:'stvrx'};
const V5={16:'vaddfp',80:'vsubfp',144:'vmulfp',208:'vmaddfp',272:'vmaddcfp',336:'vnmsubfp',400:'vmsum3fp',464:'vmsum4fp',512:'vpkshss',528:'vand',576:'vpkshus',592:'vandc',640:'vpkswss',656:'vnor',704:'vpkswus',720:'vor',768:'vpkuhum',784:'vxor',832:'vpkuhus',848:'vsel',896:'vpkuwum',912:'vslo',960:'vpkuwus',976:'vsro'};
const V63={560:'vctsxs',624:'vctuxs',688:'vcfsx',752:'vcfux',816:'vrfim',880:'vrfin',944:'vrfip',1008:'vrfiz',1584:'vrefp',1648:'vrsqrtefp',1712:'vexptefp',1776:'vlogefp',1840:'vspltw',1904:'vspltisw',2032:'vupkd3d'};
const V6={0:'vcmpeqfp',80:'vrlw',128:'vcmpgefp',208:'vslw',256:'vcmpgtfp',336:'vsraw',384:'vcmpbfp',464:'vsrw',512:'vcmpequw',640:'vmaxfp',704:'vminfp',768:'vmrghw',832:'vmrglw',896:'vupkhsb',960:'vupklsb'};
const O31={0:'cmp',32:'cmpl',4:'tw',68:'td',8:'subfc',10:'addc',11:'mulhwu',9:'mulhdu',19:'mfcr',20:'lwarx',21:'ldx',23:'lwzx',24:'slw',26:'cntlzw',27:'sld',28:'and',40:'subf',53:'ldux',54:'dcbst',55:'lwzux',58:'cntlzd',60:'andc',73:'mulhd',75:'mulhw',83:'mfmsr',84:'ldarx',86:'dcbf',87:'lbzx',104:'neg',119:'lbzux',124:'nor',136:'subfe',138:'adde',144:'mtcrf',146:'mtmsr',149:'stdx',150:'stwcx',151:'stwx',178:'mtmsrd',181:'stdux',183:'stwux',200:'subfze',202:'addze',214:'stdcx',215:'stbx',232:'subfme',233:'mulld',234:'addme',235:'mullw',246:'dcbtst',247:'stbux',266:'add',278:'dcbt',279:'lhzx',284:'eqv',311:'lhzux',316:'xor',339:'mfspr',341:'lwax',343:'lhax',371:'mftb',373:'lwaux',375:'lhaux',407:'sthx',412:'orc',439:'sthux',444:'or',457:'divdu',459:'divwu',467:'mtspr',470:'dcbi',476:'nand',489:'divd',491:'divw',534:'lwbrx',535:'lfsx',536:'srw',539:'srd',567:'lfsux',597:'lswi',598:'sync',599:'lfdx',631:'lfdux',662:'stwbrx',663:'stfsx',695:'stfsux',725:'stswi',727:'stfdx',759:'stfdux',790:'lhbrx',792:'sraw',794:'srad',824:'srawi',854:'eieio',918:'sthbrx',922:'extsh',954:'extsb',982:'icbi',983:'stfiwx',986:'extsw',1014:'dcbz',
 6:'lvsl',38:'lvsr',7:'lvebx',39:'lvehx',71:'lvewx',103:'lvx',359:'lvx',135:'stvebx',167:'stvehx',199:'stvewx',231:'stvx',487:'stvx',519:'lvlx',775:'lvlx',551:'lvrx',807:'lvrx',647:'stvlx',903:'stvlx',679:'stvrx',935:'stvrx'};
const OE=new Set(['subfc','addc','subf','neg','subfe','adde','subfze','addze','subfme','mulld','addme','mullw','add','divdu','divwu','divd','divw']);
const O19={0:'mcrf',16:'bclr',33:'crnor',129:'crandc',150:'isync',193:'crxor',225:'crnand',257:'crand',289:'creqv',417:'crorc',449:'cror',528:'bcctr'};
const O63={0:'fcmpu',32:'fcmpo',12:'frsp',14:'fctiw',15:'fctiwz',38:'mtfsb1',40:'fneg',70:'mtfsb0',72:'fmr',134:'mtfsfi',136:'fnabs',264:'fabs',583:'mffs',711:'mtfsf',814:'fctid',815:'fctidz',846:'fcfid'};
const A63={18:'fdiv',20:'fsub',21:'fadd',22:'fsqrt',23:'fsel',24:'fres',25:'fmul',26:'frsqrte',28:'fmsub',29:'fmadd',30:'fnmsub',31:'fnmadd'};
const P={2:'tdi',3:'twi',7:'mulli',8:'subfic',10:'cmpli',11:'cmpi',12:'addic',13:'addic.',14:'addi',15:'addis',16:'bc',17:'sc',18:'b',20:'rlwimi',21:'rlwinm',23:'rlwnm',24:'ori',25:'oris',26:'xori',27:'xoris',28:'andi.',29:'andis.',32:'lwz',33:'lwzu',34:'lbz',35:'lbzu',36:'stw',37:'stwu',38:'stb',39:'stbu',40:'lhz',41:'lhzu',42:'lha',43:'lhau',44:'sth',45:'sthu',46:'lmw',47:'stmw',48:'lfs',49:'lfsu',50:'lfd',51:'lfdu',52:'stfs',53:'stfsu',54:'stfd',55:'stfdu'};
const S30={0:'rldicl',2:'rldicr',4:'rldic',6:'rldimi'};
function dec(w){const op=w>>>26;switch(op){
 case 4:{const v=V1[w&0x7f3];if(v)return v+'~';if(w&0x10)return'vsldoi~';const a=VA[w&63];if(w&32&&a)return a;const x=VX[w&0x7ff];if(x)return x;const c=VCMP[w&0x3ff];return c||null}
 case 5:if(!(w&0x210))return'vperm~';return V5[w&0x3d0]?V5[w&0x3d0]+'~':null;
 case 6:{let v=V63[w&0x7f0];if(v)return v+'~';if((w&0x630)===0x210)return'vpermwi~';if((w&0x730)===0x610)return'vpkd3d~';if((w&0x730)===0x710)return'vrlimi~';const k=w&0x3d0;v=V6[k];if(v)return v+'~';v=V6[k&~0x40];if(v&&v.startsWith('vcmp'))return v+'~';return null}
 case 19:return O19[w>>>1&0x3ff]||null;
 case 30:{const x=w>>>2&7;return x<4?['rldicl','rldicr','rldic','rldimi'][x]:x===4?(w&2?'rldcr':'rldcl'):null}
 case 31:{if((w>>>2&0x1ff)===413)return'sradi';const x=w>>>1&0x3ff;let m=O31[x];if(m)return m;m=O31[x&0x1ff];return m&&OE.has(m)?m:null}
 case 58:return['ld','ldu','lwa'][w&3]||null;case 62:return['std','stdu'][w&3]||null;
 case 59:{const m=A63[w>>>1&31];return m?m+'s':null}
 case 63:{const m=O63[w>>>1&0x3ff];if(m)return m;return A63[w>>>1&31]||null}}
 return P[op]||null}
module.exports={dec};
if(require.main===module){const fs=require('fs'),d=fs.readFileSync('re/hexic2.pe'),pd=JSON.parse(fs.readFileSync('re/pdata.json'));const C={},bad={};let n=0,L=0;
 for(const[a,l]of pd){L=Math.max(L,l);for(let p=a;p<a+l;p+=4){const w=d.readUInt32BE(p-0x92000000),m=dec(w);n++;if(m)C[m]=(C[m]||0)+1;else(bad[(w>>>26)+':'+(w&0x7ff).toString(16)]??=[]).push(p.toString(16)+'='+w.toString(16))}}
 console.log(n,'max',L,Object.entries(C).sort((a,b)=>b[1]-a[1]).map(x=>x.join(' ')).join(', '));for(const k in bad)console.log(k,bad[k].length,bad[k].slice(0,3).join(' '))}

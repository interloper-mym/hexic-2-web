const fs=require('fs');const N={};for(const[l,k]of[['xam','xam'],['xboxkrnl','krnl']]){const s=fs.readFileSync(__dirname+'/../nx/repo/sdk/src/kernel/'+l+'/export_table.inc','utf8');for(const m of s.matchAll(/XE_EXPORT\(\w+,\s*(0x[0-9A-Fa-f]+),\s*(\w+),\s*(\w+)/g))N[k+'.'+parseInt(m[1])]=[m[2],m[3]]}
module.exports=N;
if(require.main===module){const{IMP}=require('./funcs.js');const F=[],V=[];for(const[a,i]of IMP){const n=N[i.lib+'.'+i.ord];(i.thunk?F:V).push((i.lib==='xam'?'x':'')+i.ord+':'+(n?n[0]:'?')+(i.thunk?'':'@'+a.toString(16)+(n&&n[1]==='kVariable'?'V':'')))}
console.log(F.join(' '));console.log();console.log(V.filter(x=>x.endsWith('V')).join(' '))
const o={};for(const[a,i]of IMP)if(i.thunk)o[i.lib+'.'+i.ord]=(N[i.lib+'.'+i.ord]||['?'])[0];fs.writeFileSync(__dirname+'/impnames.json',JSON.stringify(o))}

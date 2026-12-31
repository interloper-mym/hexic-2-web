import struct,re,bisect,json
d=open('hexic2.pe','rb').read();B=0x92000000
pd=[]
for o in range(0x7a600,0x7a600+0x12d20,8):
    a,i=struct.unpack('>II',d[o:o+8])
    if a:pd.append((a,((i>>8)&0x3fffff)*4))
pd.sort();json.dump(pd,open('pdata.json','w'));st=[a for a,_ in pd]
print(len(pd),hex(pd[0][0]),hex(pd[-1][0]))
for n,p in(('savegpr','F9C1FF68'),('restgpr','E9C1FF68'),('savefpr','D9CCFF70'),('restfpr','C9CCFF70')):
    print(n,[hex(B+m.start()) for m in re.finditer(bytes.fromhex(p),d) if m.start()%4==0][:6])
# strings
S={}
for m in re.finditer(rb'(?:\x00[\x20-\x7e]){3,}\x00\x00',d[:0x7a600]):S[B+m.start()]=m.group()[:-2].decode('utf-16-be')
for m in re.finditer(rb'[\x20-\x7e]{4,}\x00',d[:0x7a600]):S.setdefault(B+m.start(),m.group()[:-1].decode())
json.dump({hex(k):v for k,v in S.items()},open('strs.json','w'))
# refs
R={}
for f,l in pd:
    if not(0x9208e000<=f<0x92530000):continue
    hi={}
    for pc in range(f,f+l,4):
        w=struct.unpack('>I',d[pc-B:pc-B+4])[0];op=w>>26;t=w>>21&31;a=w>>16&31;im=w&0xffff;s=im-65536 if im>32767 else im
        if op==15 and a==0:hi[t]=im<<16
        elif op in(14,32,34,40,48,50,36) and a in hi:
            x=hi[a]+s&0xffffffff
            if x in S:R.setdefault(x,[]).append(f)
            if op==14 and t==a:hi.pop(t,0)
json.dump({hex(k):[hex(x) for x in sorted(set(v))] for k,v in R.items()},open('refs.json','w'))
for x in sorted(S):
    if x<0x92004000 and x in R:print(hex(x),repr(S[x])[:60],[hex(q) for q in sorted(set(R[x]))][:4])

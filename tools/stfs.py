import sys,struct,os
src,out=sys.argv[1:3]
d=open(src,'rb').read()
hs=(struct.unpack('>I',d[0x340:0x344])[0]+0xFFF)&~0xFFF
sep=d[0x37B]&1
def off(b):
    # LIVE/PIRS read-only: one hash table per level (step 1); else two
    s=1 if sep else 2
    n=b+(b//0xAA+1)*s
    if b>=0xAA: n+=(b//0x70E4+1)*s
    if b>=0x70E4: n+=s
    return hs+n*0x1000
def nxt(b):
    base=off(b-b%0xAA)-0x1000*(1 if sep else 2)
    p=base+(b%0xAA)*0x18
    return int.from_bytes(d[p+0x15:p+0x18],'big')
cnt=struct.unpack('<H',d[0x37C:0x37E])[0]; fb=int.from_bytes(d[0x37E:0x381],'little')
print('hs',hex(hs),'sep',sep,'tbl',cnt,fb,hex(off(fb)))
ents=[];b=fb
for _ in range(cnt):
    t=d[off(b):off(b)+0x1000]
    for i in range(0,0x1000,0x40):
        e=t[i:i+0x40]
        if e[0]: ents.append(e)
    b=nxt(b)
paths=[]
for e in ents:
    f=e[0x28]; name=e[:f&0x3f].decode('latin1')
    par=struct.unpack('>h',e[0x32:0x34])[0]; size=struct.unpack('>I',e[0x34:0x38])[0]
    assert '..' not in name and '/' not in name and '\\' not in name and ':' not in name
    p=(paths[par]+'/' if par>=0 else '')+name; paths.append(p)
    full=os.path.join(out,p)
    if f&0x80: os.makedirs(full,exist_ok=True); continue
    os.makedirs(os.path.dirname(full),exist_ok=True)
    b=int.from_bytes(e[0x2f:0x32],'little'); r=[];left=size
    while left>0:
        r.append(d[off(b):off(b)+min(left,0x1000)]); left-=0x1000
        if left>0: b=(b+1) if f&0x40 else nxt(b)
    data=b''.join(r); open(full,'wb').write(data)
    print(size,p,data[:8].hex(),'' if len(data)==size else 'SHORT')

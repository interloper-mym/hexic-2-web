import sys,struct,os
src,out=sys.argv[1:3]; d=open(src,'rb').read()
n=struct.unpack('>H',d[0x14:0x16])[0]; hdr=struct.unpack('>I',d[0x10:0x14])[0]; p=0x16
base=p+hdr if False else None
ents=[]
for i in range(n):
    sz,off,l=struct.unpack('>IIB',d[p:p+9]); p+=9
    nm=d[p:p+2*l].decode('utf-16le' if d[p] else 'utf-16be'); p+=2*l; ents.append((nm,sz,off))
base=p
os.makedirs(out,exist_ok=True)
for nm,sz,off in ents:
    nm=nm.replace('\\','/'); assert '..' not in nm and ':' not in nm and not nm.startswith('/')
    f=os.path.join(out,nm); os.makedirs(os.path.dirname(f),exist_ok=True); open(f,'wb').write(d[base+off:base+off+sz])
print(src[-14:],n,hex(p),d[base+ents[0][2]:][:8])

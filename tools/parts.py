import struct,sys,re
from caff import Caff
def parts(c):
    """Find (vb,stride,ib,indices) by index runs then validate a VB directly before."""
    g=c.gpu; out=[]; prev=0
    U=struct.unpack('>%dH'%(len(g)//2),g[:len(g)//2*2])
    i=0; L=len(U)
    while i+6<L:
        if not (U[i]<=2 and U[i+1]<=2 and U[i+2]<=3 and len({U[i],U[i+1],U[i+2]})==3): i+=2; continue
        mx=0;j=i
        while j<L and U[j]<=mx+6: mx=max(mx,U[j]); j+=1
        n=j-i; ok=False
        if n>=12:
            off=i*2
            for st in (16,20,24,28,32,36,40,44,48,52):
                for m in range(mx+1,max(mx-8,2),-1):
                    s=off-st*m
                    if s<prev or s-prev>4096: continue
                    if s!=prev and (s-prev)>=32 and s%4096 and s%32: continue
                    v=struct.unpack('>3f',g[s:s+12]); 
                    good=0;tot=0
                    for k in range(0,m,max(1,m//40)):
                        a=struct.unpack('>3f',g[s+k*st:s+k*st+12]); tot+=1
                        good+=all(x==x and abs(x)<3e4 and (x==0 or abs(x)>1e-12) for x in a)
                    if good==tot:
                        # normals check
                        out.append((s,st,m,off,n)); ok=True; break
                if ok: break
        if ok: prev=(j*2+3)&~3; i=(prev)//2
        else: i+=2
    return out
if __name__=='__main__':
    for f in sys.argv[1:]:
        c=Caff(f); p=parts(c); tx=[m.start() for m in re.finditer(rb'texture\x0004',c.data)]
        print(f.split('/')[-1],hex(len(c.gpu)),'tex',len(tx),[(hex(a),b,m,hex(o),n) for a,b,m,o,n in p][:14])

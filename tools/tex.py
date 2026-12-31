import sys,re,struct,zlib,os
import numpy as np
from caff import Caff
def png(path,a):
    h,w,c=a.shape; raw=b''.join(b'\0'+a[y].tobytes() for y in range(h))
    ch=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,{3:2,4:6}[c],0,0,0))+ch(b'IDAT',zlib.compress(raw,6))+ch(b'IEND',b''))
def tiled(x,y,w,bpb):
    aw=(w+31)&~31; lb=(bpb>>2)+((bpb>>1)>>(bpb>>2))
    macro=((x>>5)+(y>>5)*(aw>>5))<<(lb+7)
    micro=((x&7)+((y&6)<<2))<<lb
    off=macro+((micro&~15)<<1)+(micro&15)+((y&8)<<(3+lb))+((y&1)<<4)
    return (((off&~511)<<3)+((off&448)<<2)+(off&63)+((y&16)<<7)+(((((y&8)>>2)+(x>>3))&3)<<6))>>lb
def c565(v):
    r=(v>>11)&31;g=(v>>5)&63;b=v&31
    return np.stack([r*255//31,g*255//63,b*255//31],-1).astype(int)
def dxt(data,w,h,bpb):
    bw=(w+3)//4;bh=(h+3)//4
    idx=np.array([[tiled(x,y,bw,bpb) for x in range(bw)] for y in range(bh)])
    if (idx.max()+1)*bpb>len(data): return None
    b=np.frombuffer(data,'>u2').reshape(-1,bpb//2)[idx].astype(np.int64)
    col=b[...,-4:]; c0=col[...,0];c1=col[...,1]; a=c565(c0);e=c565(c1); op=(c0>c1)|(bpb==16)
    p=np.zeros(c0.shape+(4,4),int); p[...,0,:3]=a;p[...,1,:3]=e
    p[...,2,:3]=np.where(op[...,None],(2*a+e)//3,(a+e)//2); p[...,3,:3]=np.where(op[...,None],(a+2*e)//3,0)
    p[...,3]=255; p[...,3,3]=np.where(op,255,0)
    bits=col[...,2]|(col[...,3]<<16)
    out=np.zeros((bh*4,bw*4,4),np.uint8)
    for i in range(16):
        s=(bits>>(2*i))&3; out[i//4::4,i%4::4]=np.take_along_axis(p,s[...,None,None],-2)[...,0,:]
    if bpb==16:
        a0=b[...,0]&255;a1=b[...,0]>>8; ab=b[...,1]|(b[...,2]<<16)|(b[...,3]<<32)
        for i in range(16):
            s=(ab>>(3*i))&7
            A8=((8-s)*a0+(s-1)*a1)//7; A6=np.where(s==6,0,np.where(s==7,255,((6-s)*a0+(s-1)*a1)//5))
            out[i//4::4,i%4::4,3]=np.where(s==0,a0,np.where(s==1,a1,np.where(a0>a1,A8,A6)))
    return out[:h,:w]
if __name__=='__main__':
    out=sys.argv[1]
    for f in sys.argv[2:]:
        c=Caff(f); T=[]
        for m in re.finditer(rb'texture\x0004',c.data):
            q=m.start(); fmt=struct.unpack('>I',c.data[q+24:q+28])[0]; h,w=struct.unpack('>HH',c.data[q+36:q+40]); T.append((fmt,w,h))
        sz=[]
        for fmt,w,h in T:
            bpb={0x1a200152:8,0x1a200154:16,0x1a200153:16}.get(fmt,16)
            bw=((w+3)//4+31)&~31; bh=((h+3)//4+31)&~31; sz.append((bw*bh*bpb+4095)&~4095)
        o=len(c.gpu)-sum(sz); n=os.path.basename(f)[:-8]
        print(n,hex(len(c.gpu)),'texstart',hex(o),[(hex(a),b,d) for a,b,d in T])
        for i,((fmt,w,h),z) in enumerate(zip(T,sz)):
            if fmt in (0x1a200152,0x1a200154):
                im=dxt(c.gpu[o:o+z],w,h,8 if fmt==0x1a200152 else 16)
                if im is not None: png('%s/%s_%d.png'%(out,n,i),im)
            o+=z

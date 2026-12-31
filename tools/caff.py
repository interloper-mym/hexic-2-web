import struct,re
class Caff:
    def __init__(s,f):
        d=s.d=open(f,'rb').read(); i=0x78; s.sec=[]
        n=3 if b'.gpu\0.data' in d[0x78:0x100] else 2
        for k in range(n):
            q=d[i:i+33]; s.sec.append(struct.unpack('>I',q[9:13])[0]); i+=33
        tot=sum(s.sec); s.h=len(d)-tot; o=s.h; s.parts=[]
        for z in s.sec: s.parts.append(d[o:o+z]); o+=z
        if n==2: s.parts=[b'']+s.parts
        s.gpu,s.data,s.stream=s.parts

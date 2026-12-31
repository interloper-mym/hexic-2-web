import aud,sys,numpy as np,struct,json,os
R=sys.argv[-1];F=json.load(open(R+'/tools/frames.json'));bad=0;t=R+'/tools/_t.xma'
for n,fr in F.items():
    f=R+'/x/Media/Audio/Effects/'+n+'.xma';d=open(f,'rb').read();i=d.index(b'data');L=struct.unpack('<I',d[i+4:i+8])[0]&~2047;p=d[i+8:i+8+L];K=2 if L>2048 else 8
    b=bytearray(d[:i])+b'data'+struct.pack('<I',L*K)+p*K;b[4:8]=struct.pack('<I',len(b)-8);open(t,'wb').write(b)
    s=aud.Sound(t);r,c=int(s.specs[0]),int(s.specs[1]);a=np.asarray(s.data());N=fr*512
    if len(a)<N: bad+=1;print('SHORT',n,len(a),N)
    a=a[:N]
    a=np.concatenate([a,np.zeros((max(2304,6912-len(a)),c),a.dtype)]).astype(np.float32);a=np.ascontiguousarray(a)
    aud.Sound.buffer(a,r).write(R+'/aud2/'+n+'.mp3',r,c,aud.FORMAT_S16,aud.CONTAINER_MP3,aud.CODEC_MP3,80000)
os.remove(t);print(len(F),'bad',bad)

import aud,sys,glob,os
a=sys.argv[sys.argv.index('--')+1:]; X,out,mode=a[:3]; part=a[3:]
os.makedirs(out,exist_ok=True)
fs=sorted(glob.glob(X+('/Media/Audio/Music/*.wma' if mode=='m' else '/Media/Audio/Effects/*.xma')))
if part: fs=fs[int(part[0])::int(part[1])]
for f in fs:
    s=aud.Sound(f); o=out+'/'+os.path.basename(f)[:-4]+'.mp3'
    s.write(o,int(s.specs[0]),int(s.specs[1]),aud.FORMAT_S16,aud.CONTAINER_MP3,aud.CODEC_MP3,96000 if mode=='m' else 80000)
    print('OK',os.path.basename(o),s.specs,os.path.getsize(o))

import re
D='/WORK/dir/'
exec(open(D+'assets.py').read().split("rep={}")[0])
DG={'dawn':(('#6E6A86','#F9EDEA',.6),('#2B2D40','#C9BFD6',.5)),'film':(('#7E6866','#FCF0E2',.42),('#35292C','#DBC1B0',.4)),'mist':(('#58717D','#EEF5F3',.45),('#1D2C36','#B0C9D0',.4))}
for k,p in PAL.items():
    n=p['night']
    ImageOps.fit(grade(cor,n['lo'],p['s'][3],.45,1.15),(600,1066),Image.LANCZOS).save(O+k+'-corn.webp',quality=76)
    for s,(a,b,c) in zip(('door','doorn'),DG[k]): grade(door,a,b,c,.62 if s=='door' else .85).resize((600,1066),Image.LANCZOS).save(O+k+'-'+s+'.webp',quality=76)
s=Image.new('RGB',(9*200,360))
for i,k in enumerate(PAL):
    for j,f in enumerate(('corn','door','doorn')): s.paste(Image.open(O+f'{k}-{f}.webp').resize((198,352)),((i*3+j)*200,0))
s.save(N+'peek.png')

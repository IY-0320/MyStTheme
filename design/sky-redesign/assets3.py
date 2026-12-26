D='/WORK/dir/'
exec(open(D+'assets.py').read().split("rep={}")[0])
G={'dawn':('#5E6C86','#F6ECEC',.62),'film':('#7A6A62','#FBF0DF',.45),'mist':('#4C6B77','#EFF6F4',.6)}
s=Image.new('RGB',(6*150,2*266))
for i,(k,p) in enumerate(PAL.items()):
    n=p['night']
    for j,(f,num) in enumerate((('pool',58),('lad',51))):
        src=Image.open(N+f'{num}.png').convert('RGB')
        a,b,c=G[k]; d=ImageOps.fit(grade(src,a,b,c,.9),(520,1066),Image.LANCZOS); d.save(O+f'{k}-{f}.webp',quality=74)
        e=ImageOps.fit(grade(src,n['lo'],p['s'][3],.5,1.15),(520,1066),Image.LANCZOS); e.save(O+f'{k}-{f}n.webp',quality=74)
        s.paste(d.resize((150,266)),(i*300,j*266)); s.paste(e.resize((150,266)),(i*300+150,j*266))
s.save(D+'peek-load.png')

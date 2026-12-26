D='/WORK/dir/'
exec(open(D+'assets.py').read().split("rep={}")[0])
G={'dawn':('#4A5068','#F6ECEC',.68),'film':('#5C4C46','#FBF0DF',.55),'mist':('#39545F','#EFF6F4',.66)}
P=[(58,.5),(57,.42),(54,.62),(55,.4),(53,.62),(51,.5),(49,.57),(50,.42),(52,.34),(56,.5)]
s=Image.new('RGB',(10*150,3*308))
for i,(k,p) in enumerate(PAL.items()):
    a,b,c=G[k]
    for j,(n,x) in enumerate(P):
        d=ImageOps.fit(grade(Image.open(N+f'{n}.png').convert('RGB'),a,b,c,.85),(520,1066),Image.LANCZOS,centering=(x,.4)); d.save(O+f'{k}-l{n}.webp',quality=72)
        s.paste(d.resize((150,308)),(j*150,i*308))
s.save(D+'peek-load.png')

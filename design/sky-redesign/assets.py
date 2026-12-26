from PIL import Image,ImageOps,ImageEnhance,ImageDraw,ImageFilter,ImageChops
import json
N='/WORK/new/'; O='/WORK/dir/a/'
I='/home/user/MyStTheme/modules/dream-theme/img/'
import os; os.makedirs(O,exist_ok=True)
h=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
PAL=json.load(open(O+'../pal.json'))
def grade(im,lo,hi,sat,g=.9,mix=None,a=0):
    im=ImageEnhance.Color(im.convert('RGB')).enhance(sat); lo,hi=h(lo),h(hi)
    ch=[c.point([int(lo[i]+(hi[i]-lo[i])*((v/255)**g)) for v in range(256)]) for i,c in enumerate(im.split())]
    im=Image.merge('RGB',ch); return Image.blend(im,Image.new('RGB',im.size,h(mix)),a) if mix else im
dust=ImageOps.autocontrast(ImageOps.fit(Image.open(N+'61.png').convert('L'),(500,1026),Image.LANCZOS),cutoff=1)
sea=Image.open(N+'65.png').crop((8,0,728,560)); cor=Image.open(N+'59.png'); door=Image.open(N+'52.png')
L=lambda p:sum(k*((c/255/12.92) if c/255<=.03928 else ((c/255+.055)/1.055)**2.4) for k,c in zip((.2126,.7152,.0722),p))
rep={}
for k,p in PAL.items():
    d,n=p['day'],p['night']
    day=ImageOps.colorize(dust,d['lo'],d['hi']); day.save(O+k+'-day.webp',quality=72)
    ngt=ImageOps.colorize(dust,n['lo'],n['hi']); ngt.save(O+k+'-night.webp',quality=72)
    ImageOps.fit(grade(cor,p['g'][0],p['g'][1],p['g'][2],.8),(600,1066),Image.LANCZOS).save(O+k+'-cor.webp',quality=78)
    grade(sea,p['s'][0],p['s'][1],p['s'][2],.9,d['hi'],.25).resize((600,467),Image.LANCZOS).save(O+k+'-sea.webp',quality=70)
    grade(sea,n['lo'],p['s'][3],.45,1.3).resize((600,467),Image.LANCZOS).save(O+k+'-sean.webp',quality=70)
    grade(Image.open(N+'76.png'),'#000000',p['paper'],.6,1).resize((460,682)).save(O+k+'-paper.webp',quality=70)
    rep[k]={}
    for nm,im,c,q in(('day',day,d,.02),('night',ngt,n,.98)):
        v=sorted(L(x) for x in im.resize((125,256)).get_flattened_data()); w=v[int(len(v)*q)]
        rep[k][nm]={t:round((max(w,L(h(c[t])))+.05)/(min(w,L(h(c[t])))+.05),1) for t in('ink','dlg','th','quo','sub')}
grade(door,'#4c4a60','#f0e6e2',.72,.78).resize((600,1066)).save(O+'door.webp',quality=78)
Image.open(N+'sera.png').save(O+'sera.webp',quality=86)
Image.open(N+'c-pola.webp').resize((480,588)).save(O+'pola.webp',quality=84)
for f in('c-tape','c-moon','c-fly'):
    i=Image.open(N+f+'.png'); i.thumbnail((260,260)); i.save(O+f+'.webp',quality=86)
i=Image.open(N+'c-pearl.png'); i.thumbnail((520,520)); i.save(O+'c-pearl.webp',quality=82)
g=Image.open(N+'c-glass.webp').crop((0,0,500,646)); g.save(O+'glass.webp',quality=70)
for f in('rs-moonsky',): Image.open(I+f+'.webp').save(O+f+'.webp',quality=88)
# 82: open window, glass and outside removed
w=Image.open(N+'82.png').convert('RGB'); w=w.resize((1472,1472),Image.LANCZOS); m=w.copy()
key=(255,0,255)
seeds=[(4,4),(736,20),(4,1400),(1468,1400),(736,1440),(736,760)]+[(x*2,y*2) for x in(121,150,582,614) for y in(180,350,560)]+[(x*2,y*2) for x in(119,581,616) for y in(120,640)]
for s in seeds:
    if min(m.getpixel(s))>246: ImageDraw.floodfill(m,s,key,thresh=14)
a=Image.new('L',w.size,255); a.putdata([0 if q==key else 255 for q in m.get_flattened_data()])
a=a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1)); w=grade(w,'#6b6470','#f7f2ee',.7,1).convert('RGBA'); w.putalpha(a); w=w.resize((736,736),Image.LANCZOS); w.crop((76,8,660,726)).save(O+'window.webp',quality=86)
json.dump(rep,open(O+'../contrast.json','w')); 
for k in rep: print(k,rep[k])
print(sum(os.path.getsize(O+f) for f in os.listdir(O))//1024,'KB')
s=Image.new('RGB',(1560,620),(120,130,150)); x=0
for f in(list(PAL)[0]+'-cor',list(PAL)[1]+'-cor',list(PAL)[2]+'-cor','door','window'):
    t=Image.open(O+f+'.webp').convert('RGBA'); t.thumbnail((340,600)); s.paste(t,(x,0),t); x+=t.width+8
s.save(N+'peek.png')

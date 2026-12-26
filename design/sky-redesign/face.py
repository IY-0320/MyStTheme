from PIL import Image,ImageDraw,ImageFilter,ImageEnhance,ImageChops
import math
S='/WORK/'
src=Image.open(S+'new/sera.png').convert('RGB'); K=8; B=(120,60,280,220)
base=src.crop(B).resize((1280,1280),Image.LANCZOS)
def fill(c,poly,col,bl=7):
    m=Image.new('L',c.size,0); ImageDraw.Draw(m).polygon(poly,fill=255); m=m.filter(ImageFilter.GaussianBlur(bl)); c.paste(Image.new('RGB',c.size,col),(0,0),m)
def curve(c,p0,p1,p2,w,col,taper=.35):
    L=Image.new('L',c.size,0); d=ImageDraw.Draw(L)
    for i in range(121):
        t=i/120; x=(1-t)**2*p0[0]+2*t*(1-t)*p1[0]+t*t*p2[0]; y=(1-t)**2*p0[1]+2*t*(1-t)*p1[1]+t*t*p2[1]
        r=w/2*(taper+(1-taper)*math.sin(math.pi*t)); d.ellipse((x-r,y-r,x+r,y+r),fill=255)
    c.paste(Image.new('RGB',c.size,col),(0,0),L.filter(ImageFilter.GaussianBlur(2)))
def blush(c,a):
    m=Image.new('L',c.size,0); d=ImageDraw.Draw(m); d.ellipse((395,690,525,775),fill=a); d.ellipse((755,610,900,700),fill=a); c.paste(Image.new('RGB',c.size,(232,110,110)),(0,0),m.filter(ImageFilter.GaussianBlur(24)))
SK=(229,193,182); LS=(70,28,38)
def shut(c,up):
    fill(c,[(338,560),(360,520),(430,508),(500,545),(520,600),(500,650),(440,682),(392,672),(355,625)],(224,184,172))
    fill(c,[(705,530),(745,470),(820,438),(900,440),(936,470),(925,540),(885,592),(800,598),(750,575)],(224,186,175))
    if up: curve(c,(336,628),(420,530),(512,622),17,LS); curve(c,(722,556),(815,452),(930,530),17,LS)
    else: curve(c,(336,590),(428,676),(516,606),17,LS); curve(c,(722,530),(828,600),(934,500),17,LS)
def nomouth(c): fill(c,[(575,790),(600,772),(700,768),(765,770),(765,820),(700,850),(600,850),(575,835)],SK,8)
def happy(c): shut(c,True); nomouth(c); d=[(610,800),(675,822),(742,786),(722,850),(680,876),(636,858)]; fill(c,d,(150,52,62),3); fill(c,[(645,845),(690,838),(715,845),(684,868)],(226,120,120),4); curve(c,(604,800),(676,830),(748,784),7,LS); blush(c,120)
def shy(c): blush(c,215); nomouth(c); curve(c,(632,822),(655,806),(676,818),8,(120,48,56)); curve(c,(676,818),(698,826),(718,804),8,(120,48,56))
def wow(c): nomouth(c); m=[(676+34*math.cos(a/12*math.pi),826+36*math.sin(a/12*math.pi)) for a in range(24)]; fill(c,m,(110,40,50),2); m=[(677+24*math.cos(a/12*math.pi),836+20*math.sin(a/12*math.pi)) for a in range(24)]; fill(c,m,(204,98,104),4)
def sad(c): shut(c,False); nomouth(c); curve(c,(628,836),(680,802),(728,820),8,(110,45,52)); 
def tone(im,sat,br,tint,a): im=ImageEnhance.Color(im).enhance(sat); im=ImageEnhance.Brightness(im).enhance(br); return Image.blend(im,ImageChops.multiply(im,Image.new('RGB',im.size,tint)),a)
W=Image.new('RGB',(5*330+5*250,500),'white')
for i,(n,f,t) in enumerate((('calm',None,None),('happy',happy,(1,1.05,(255,240,215),.7)),('shy',shy,(.95,1.02,(255,222,220),.7)),('wow',wow,(.9,1,(225,235,250),.7)),('sad',sad,(.72,.86,(185,195,235),.75)))):
    im=src.resize((800,1200),Image.LANCZOS)
    if f: c=base.copy(); f(c); im.paste(c.resize((320,320),Image.LANCZOS),(240,120))
    if t: im=tone(im,*t)
    im=im.resize((600,900),Image.LANCZOS); im.save(S+f'dir/a/s-{n}.webp',quality=80)
    W.paste(im.resize((330,495)),(i*330,0)); W.paste(im.crop((180,90,420,330)).resize((248,248)),(5*330+i*250,0))
W.save(S+'dir/peek-face.png')

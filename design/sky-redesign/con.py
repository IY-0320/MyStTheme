import json,glob,re
from PIL import Image
L=lambda c:sum(w*((v/255/12.92) if v<=10 else ((v/255+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),c))
bad={}
for f in sorted(glob.glob('c-*.json')):
    im=Image.open(f[:-5]+'.png').convert('RGB')
    for t,c,x,y,w,h,cap in json.load(open(f)):
        if x<0 or y<0 or x+w>im.width or y+h>im.height or w<3: continue
        a=L([int(v) for v in re.findall(r'\d+',c)[:3]]); z=im.crop((int(x),int(y+3),int(x+w),int(y+h-3)));px=[L(p) for p in set(z.get_flattened_data())] if w*h<400 else [L(p) for p in z.resize((max(1,int(w/2)),max(1,int(h/2)))).get_flattened_data()]
        k=sorted((max(a,p)+.05)/(min(a,p)+.05) for p in px)[int(len(px)*.05)]
        if k<4.5: bad.setdefault((t,cap),[]).append((f[2:-5],round(k,1)))
for k,v in bad.items(): print(k,min(x[1] for x in v),len(v),v[:4])
print('files',len(glob.glob('c-*.json')))

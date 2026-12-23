from PIL import Image, ImageDraw
import os
out='W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/icons'
os.makedirs(out, exist_ok=True)
size=512
img=Image.new('RGBA',(size,size),(0,0,0,0))
d=ImageDraw.Draw(img)
# rounded dark tile
d.rounded_rectangle([16,16,496,496], radius=108, fill=(20,24,34,255))
# orange hex/plug shape
d.rounded_rectangle([92,92,420,420], radius=84, fill=(217,119,87,255))
# two chain links in white
d.rounded_rectangle([150,212,280,300], radius=44, outline=(255,255,255,255), width=26)
d.rounded_rectangle([232,212,362,300], radius=44, outline=(255,255,255,255), width=26)
# small spark
d.rounded_rectangle([330,120,392,182], radius=18, fill=(93,209,194,255))
img.save(os.path.join(out,'icon.png'))
img.save(os.path.join(out,'128x128@2x.png'))
img.resize((128,128), Image.LANCZOS).save(os.path.join(out,'128x128.png'))
img.resize((32,32), Image.LANCZOS).save(os.path.join(out,'32x32.png'))
ico_sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)]
img.resize((256,256), Image.LANCZOS).save(os.path.join(out,'icon.ico'), format='ICO', sizes=ico_sizes)
print('icons ok')

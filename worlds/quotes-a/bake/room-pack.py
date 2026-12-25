from PIL import Image; import os,sys
Image.MAX_IMAGE_PIXELS=None
d='D:/codestuff/tengrand-samples/worlds/quotes-a/room-light.avif'
im=Image.open('room/light.png').convert('RGB').transpose(Image.FLIP_TOP_BOTTOM); im.save(d,quality=int(sys.argv[1]) if len(sys.argv)>1 else 86,subsampling="4:4:4",speed=4); print(im.size,os.path.getsize(d)//1024,'KB')

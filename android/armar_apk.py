# Reemplaza la parte web del APK y lo deja listo para firmar.
import sys, zipfile, os
base, src, out = sys.argv[1:4]
web = ['index.html','ui.css','drawing.js','app.js','uso.js','solicitudes.js','app.webmanifest','icons/marca.svg','icons/icon-192.png','icons/icon-512.png']
zin = zipfile.ZipFile(base)
with zipfile.ZipFile(out, 'w') as zout:
    for i in zin.infolist():
        if i.filename.startswith('META-INF/') or i.filename.startswith('assets/'): continue
        zout.writestr(i, zin.read(i.filename), compress_type=i.compress_type)
    for f in web:
        ct = zipfile.ZIP_STORED if f.endswith('.png') else zipfile.ZIP_DEFLATED
        zout.write(os.path.join(src, f), 'assets/' + f, compress_type=ct)

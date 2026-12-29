# Esquemas

App táctil en español para dibujar o anotar una imagen. Cada sesión empieza con un lienzo blanco. Puedes salir a copiar una imagen y volver al mismo dibujo mientras la app sigue abierta.

[Descargar Esquemas para Android](https://github.com/handeress/Esquemas/raw/refs/heads/main/descargas/Esquemas.apk) · [Abrir en el navegador](https://handeress.github.io/Esquemas/)

## Dibujar

- El **Lápiz** dibuja a mano alzada. Para **Línea** y **Flecha**, toca el inicio y el final o arrastra entre los dos puntos.
- En **Figuras** hay círculo, cuadrado, rectángulo, óvalo, triángulo y rombo. **Texto** coloca una o varias líneas en el punto que toques.
- **Borrar** quita el trazo, figura o texto que toques o por donde pases el dedo (la imagen pegada no se borra; para quitarla usa deshacer o Nuevo lienzo).
- **Color** permite cambiar el tono y el grosor. Las flechas superiores deshacen y rehacen.
- **Nuevo** (esquina izquierda) empieza un lienzo en blanco; deshacer lo recupera. El botón **⋯** tiene Mover o escalar imagen, Ocultar herramientas y la versión.

- **Resaltar** pinta ancho y transparente, sin tapar lo de abajo (arranca en amarillo). **Cota** marca los dos extremos y pide la medida, que queda escrita sobre la línea.
- **Dos dedos** acercan y mueven el lienzo (en el PC, la rueda del mouse); el botón «200 % · Ver todo» vuelve. Lo que se guarda o comparte sale siempre completo.
- **⋯ → Cuadrícula**: guía en pantalla que no sale en la imagen; líneas, flechas, cotas y figuras se pegan a ella.

## Imágenes

**Pegar** centra la imagen del portapapeles, respeta su proporción y la coloca detrás de los trazos. Al pegar queda en modo ajuste: un dedo la mueve, dos dedos la escalan (o los botones − y +) y **Listo** vuelve a dibujar. Para ajustarla otra vez: ⋯ → Mover o escalar imagen. **Galería** trae una imagen guardada en el celular, con el mismo ajuste. **Compartir** manda la imagen a WhatsApp u otra app. **⋯ → Copiar captura** copia el lienzo como PNG.

En Android 10 o posterior, **Guardar** crea un PNG en el álbum **Esquemas** de la galería (carpeta `Pictures/Esquemas`). Cada imagen se guarda solo cuando pulsas el botón. La app funciona sin conexión. En el navegador, Guardar descarga el PNG o abre las opciones de Fotos en iPhone y iPad. Si el navegador limita el portapapeles, la app muestra el pegado o copiado manual.

## Celular

- Atrás cierra primero lo que esté abierto (menú, panel, ajuste de imagen, herramientas ocultas); con todo cerrado, sale de la app.
- En el navegador del celular aparece el botón **Instalar** cuando el navegador lo ofrece. En el APK no hace falta.
- La versión se ve en el menú ⋯.

## Desarrollo

El lienzo usa Canvas 2D y JavaScript sin dependencias externas. Para probar la web desde la raíz, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`. En HTTPS puedes instalar la web desde el navegador y volver a abrirla sin conexión después de la primera carga. El código Android usa el portapapeles del sistema y MediaStore.

Para compilar el APK en Linux con JDK 17 o 21, Python 3, Android SDK Platform 35 y Build Tools 35.0.0:

```sh
export ANDROID_HOME=/ruta/al/sdk
./android/build.sh
```

El resultado queda en `build/Esquemas.apk`.

Si solo cambia la parte web (index.html, ui.css, drawing.js, app.js, íconos) no hace falta el SDK: `python3 android/armar_apk.py descargas/Esquemas.apk . sin_firmar.apk`, luego `repro-apk zipalign` y firmar con `apksigner sign --min-sdk-version 29`. La firma vigente (desde 1.1) y el `apksigner.jar` están en el repo privado `Bitacora-datos/herramientas/firmas/`. Por defecto se usa la firma local de desarrollo. Para firmar una actualización se usa la misma clave privada con `ESQUEMAS_KEYSTORE`, `ESQUEMAS_KEY_ALIAS` y `ESQUEMAS_STORE_PASS`. El instalador distribuido está en `descargas/Esquemas.apk`.

La rama `gh-pages` publica la raíz del proyecto. Para actualizarla después de un cambio en `main`, ejecuta `git push origin main:gh-pages`. Al cambiar recursos web, incrementa la versión de la caché en `sw.js`.

## Versiones

- 1.3 (28/12/2026): cotas, cuadrícula, acercar con dos dedos, Compartir y resaltador. Pedir cambios desde ⋯ (en el APK se pega la llave una vez) y registro de uso sin contenido. El APK pide permiso de internet solo para eso (api.github.com).
- 1.2 (04/12/2026): botón Nuevo en la esquina en vez del logo, botón Galería, menú ⋯.
- 1.1 (04/12/2026): borrador de trazos, mover y escalar la imagen pegada, versión visible, botón Instalar en el navegador del celular, atrás por niveles. APK con firma nueva (hay que desinstalar la 1.0 antes de instalar).
- 1.0 (04/12/2026): lienzo, lápiz, línea, flecha, figuras, texto, colores, pegar, capturar y guardar; APK Android.

## APK

Lo compila GitHub (`.github/workflows/apk.yml`) con firma de prueba; Claude lo baja, lo firma con la clave de `Bitacora-datos/herramientas/firmas/` y lo deja en `descargas/`.

# Esquemas

App táctil en español para dibujar o anotar una imagen. Cada sesión empieza con un lienzo blanco. Puedes salir a copiar una imagen y volver al mismo dibujo mientras la app sigue abierta.

[Descargar Esquemas para Android](https://github.com/handeress/Esquemas/raw/refs/heads/main/descargas/Esquemas.apk) · [Abrir en el navegador](https://handeress.github.io/Esquemas/)

## Dibujar

- El **Lápiz** dibuja a mano alzada. Para **Línea** y **Flecha**, toca el inicio y el final o arrastra entre los dos puntos.
- En **Figuras** hay círculo, cuadrado, rectángulo, óvalo, triángulo y rombo. **Texto** coloca una o varias líneas en el punto que toques.
- **Color** permite cambiar el tono y el grosor. Las flechas superiores deshacen y rehacen.
- El menú **Esquemas** permite empezar otro lienzo u ocultar las herramientas.

## Imágenes

**Pegar** centra la imagen del portapapeles, respeta su proporción y la coloca detrás de los trazos. También puedes elegir una imagen de la galería. **Capturar** copia solo el lienzo como PNG.

En Android 10 o posterior, **Guardar** crea un PNG en el álbum **Esquemas** de la galería (carpeta `Pictures/Esquemas`). Cada imagen se guarda solo cuando pulsas el botón. La app funciona sin conexión. En el navegador, Guardar descarga el PNG o abre las opciones de Fotos en iPhone y iPad. Si el navegador limita el portapapeles, la app muestra el pegado o copiado manual.

## Desarrollo

El lienzo usa Canvas 2D y JavaScript sin dependencias externas. Para probar la web desde la raíz, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`. En HTTPS puedes instalar la web desde el navegador y volver a abrirla sin conexión después de la primera carga. El código Android usa el portapapeles del sistema y MediaStore.

Para compilar el APK en Linux con JDK 17 o 21, Python 3, Android SDK Platform 35 y Build Tools 35.0.0:

```sh
export ANDROID_HOME=/ruta/al/sdk
./android/build.sh
```

El resultado queda en `build/Esquemas.apk`. Por defecto se usa la firma local de desarrollo. Para firmar una actualización se usa la misma clave privada con `ESQUEMAS_KEYSTORE`, `ESQUEMAS_KEY_ALIAS` y `ESQUEMAS_STORE_PASS`. El instalador distribuido está en `descargas/Esquemas.apk`.

La rama `gh-pages` publica la raíz del proyecto. Para actualizarla después de un cambio en `main`, ejecuta `git push origin main:gh-pages`. Al cambiar recursos web, incrementa la versión de la caché en `sw.js`.

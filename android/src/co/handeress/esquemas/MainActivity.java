package co.handeress.esquemas;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int CHOOSE_IMAGE = 13, CHOOSE_FILES = 14;
    private ValueCallback<Uri[]> filesCallback;
    private static final HashSet<String> ASSETS = new HashSet<>(Arrays.asList("index.html", "ui.css",
            "drawing.js", "app.js", "uso.js", "solicitudes.js", "app.webmanifest", "icons/marca.svg", "icons/icon-192.png", "icons/icon-512.png"));
    private final ConcurrentHashMap<String, Uri> imports = new ConcurrentHashMap<>();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.WHITE);
        web = new WebView(this);
        frame.addView(web);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
            WindowInsetsController bars = getWindow().getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (bars != null) bars.setSystemBarsAppearance(light, light);
            frame.requestApplyInsets();
        }
        web.setBackgroundColor(Color.WHITE);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true); // solo para leer la foto que él mismo escoge en "Pedir cambios"
        web.getSettings().setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filesCallback != null) filesCallback.onReceiveValue(null);
                filesCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(intent, CHOOSE_FILES); return true; }
                catch (RuntimeException e) { filesCallback = null; return false; }
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                // Lo único que sale a internet: los datos de Andrés en GitHub. Las fotos escogidas las lee el sistema.
                if ("https".equals(uri.getScheme()) && "api.github.com".equals(uri.getHost())) return null;
                if ("blob".equals(uri.getScheme()) || "content".equals(uri.getScheme())) return null;
                return localResponse(uri);
            }
        });
        web.addJavascriptInterface(new Phone(), "EsquemasNative");
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private WebResourceResponse localResponse(Uri uri) {
        String path = uri.getPath();
        if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && path != null) {
            try {
                if (path.startsWith("/import/")) {
                    Uri image = imports.remove(path.substring(8));
                    if (image != null) return decodedImage(image);
                } else if (path.startsWith("/") && ASSETS.contains(path.substring(1))) {
                    String type = "text/html";
                    if (path.endsWith(".css")) type = "text/css";
                    else if (path.endsWith(".js")) type = "application/javascript";
                    else if (path.endsWith(".webmanifest")) type = "application/manifest+json";
                    else if (path.endsWith(".png")) type = "image/png";
                    else if (path.endsWith(".svg")) type = "image/svg+xml";
                    InputStream data = getAssets().open(path.substring(1));
                    return new WebResourceResponse(type, type.startsWith("image/") ? null : "UTF-8", data);
                }
            } catch (IOException | RuntimeException ignored) { /* Devuelve un error legible a la interfaz. */ }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse decodedImage(Uri image) throws IOException {
        // ImageDecoder aplica la orientación EXIF antes de entregar la foto al lienzo.
        Bitmap bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(), image), (decoder, info, src) -> {
            int w = info.getSize().getWidth(), h = info.getSize().getHeight();
            double scale = Math.min(1, Math.min(3072.0 / Math.max(w, h), Math.sqrt(4000000.0 / ((double) w * h))));
            decoder.setTargetSize(Math.max(1, (int) Math.round(w * scale)), Math.max(1, (int) Math.round(h * scale)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)) throw new IOException("Imagen ilegible");
            return new WebResourceResponse("image/png", null, new ByteArrayInputStream(bytes.toByteArray()));
        } finally { bitmap.recycle(); }
    }

    private void event(String type, String message) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) {
                web.evaluateJavascript("window.onEsquemasEvent && window.onEsquemasEvent(" +
                        JSONObject.quote(type) + "," + JSONObject.quote(message) + ")", null);
            }
        });
    }

    private void offerImage(Uri uri) {
        String token = UUID.randomUUID().toString();
        imports.put(token, uri);
        event("image", token);
    }

    private final class Phone {
        @JavascriptInterface public void pasteImage() {
            runOnUiThread(() -> {
                try {
                    ClipboardManager clipboard = getSystemService(ClipboardManager.class);
                    ClipData clip = clipboard.getPrimaryClip();
                    if (clip != null) {
                        for (int i = 0; i < clip.getItemCount(); i++) {
                            Uri uri = clip.getItemAt(i).getUri();
                            if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) continue;
                            String type = getContentResolver().getType(uri);
                            if ((type != null && type.startsWith("image/")) || clip.getDescription().hasMimeType("image/*")) {
                                offerImage(uri);
                                return;
                            }
                        }
                    }
                } catch (RuntimeException ignored) { /* El permiso temporal de la imagen puede haber caducado. */ }
                event("empty", "");
            });
        }

        @JavascriptInterface public void chooseImage() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try { startActivityForResult(intent, CHOOSE_IMAGE); }
                catch (RuntimeException e) { event("notice", "No se pudo abrir la galería."); }
            });
        }

        @JavascriptInterface public void exportPng(String mode, String encoded) {
            if (!"save".equals(mode) && !"copy".equals(mode) && !"share".equals(mode)) return;
            worker.execute(() -> {
                try {
                    if (encoded == null || encoded.length() > 48000000) throw new IOException("Tamaño de imagen");
                    byte[] png = Base64.decode(encoded, Base64.DEFAULT);
                    if (png.length < 8 || png[0] != (byte) 0x89 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') throw new IOException("PNG inválido");
                    if ("save".equals(mode)) {
                        saveToGallery(png);
                        event("notice", "Guardado en la galería · Esquemas");
                    } else if ("share".equals(mode)) shareImage(png);
                    else copyImage(png);
                } catch (IOException | RuntimeException e) {
                    event("notice", "No se pudo " + ("save".equals(mode) ? "guardar" : "share".equals(mode) ? "compartir" : "copiar") + " la imagen. Vuelve a intentarlo.");
                }
            });
        }
    }

    private void shareImage(byte[] png) throws IOException {
        Uri uri = cacheImage(png);
        runOnUiThread(() -> {
            if (isDestroyed()) return;
            Intent send = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newUri(getContentResolver(), "Esquema", uri));
            try { startActivity(Intent.createChooser(send, null)); event("shared", ""); }
            catch (RuntimeException e) { event("notice", "No se pudo compartir la imagen."); }
        });
    }

    private void copyImage(byte[] png) throws IOException {
        Uri uri = cacheImage(png);
        runOnUiThread(() -> {
            if (isDestroyed()) return;
            try {
                getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newUri(getContentResolver(), "Esquema", uri));
                event("notice", "Captura copiada al portapapeles.");
            } catch (RuntimeException e) { event("notice", "No se pudo copiar la captura."); }
        });
    }

    private Uri cacheImage(byte[] png) throws IOException {
        File dir = new File(getCacheDir(), "capturas");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Caché no disponible");
        File[] old = dir.listFiles();
        long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
        if (old != null) for (File f : old) if (f.lastModified() < cutoff) f.delete();
        String name = UUID.randomUUID().toString() + ".png";
        File out = new File(dir, name);
        try (OutputStream stream = new FileOutputStream(out)) { stream.write(png); }
        Uri uri = new Uri.Builder().scheme("content").authority(ClipboardProvider.AUTHORITY).appendPath("capturas").appendPath(name).build();
        return uri;
    }

    private void saveToGallery(byte[] png) throws IOException {
        ContentResolver resolver = getContentResolver();
        ContentValues values = new ContentValues();
        String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.ROOT).format(new Date());
        values.put(MediaStore.Images.Media.DISPLAY_NAME, "Esquema-" + stamp + ".png");
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Esquemas/");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (uri == null) throw new IOException("Destino no disponible");
        boolean complete = false;
        try {
            try (OutputStream stream = resolver.openOutputStream(uri, "w")) {
                if (stream == null) throw new IOException("Galería no disponible");
                stream.write(png);
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(uri, values, null, null) != 1) throw new IOException("Imagen sin publicar");
            complete = true;
        } finally { if (!complete) resolver.delete(uri, null, null); }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == CHOOSE_FILES) {
            if (filesCallback == null) return;
            Uri[] picked = null;
            if (result == RESULT_OK && data != null) {
                ClipData many = data.getClipData();
                if (many != null) { picked = new Uri[many.getItemCount()]; for (int i = 0; i < picked.length; i++) picked[i] = many.getItemAt(i).getUri(); }
                else if (data.getData() != null) picked = new Uri[] { data.getData() };
            }
            filesCallback.onReceiveValue(picked);
            filesCallback = null;
            return;
        }
        if (request == CHOOSE_IMAGE && result == RESULT_OK && data != null && data.getData() != null) offerImage(data.getData());
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("Boolean(window.closeEsquemasOverlay && window.closeEsquemasOverlay())", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override protected void onDestroy() {
        imports.clear();
        worker.shutdown();
        web.removeJavascriptInterface("EsquemasNative");
        web.destroy();
        super.onDestroy();
    }
}

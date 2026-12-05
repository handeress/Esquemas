package co.handeress.esquemas;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;
import java.util.regex.Pattern;

/** Lectura temporal de capturas que Android comparte a través del portapapeles. */
public final class ClipboardProvider extends ContentProvider {
    static final String AUTHORITY = "co.handeress.esquemas.clipboard";
    private static final Pattern NAME = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.png");

    @Override public boolean onCreate() { return true; }

    private File file(Uri uri) {
        List<String> segments = uri.getPathSegments();
        if (!AUTHORITY.equals(uri.getAuthority()) || segments.size() != 2 ||
                !"capturas".equals(segments.get(0)) || !NAME.matcher(segments.get(1)).matches()) {
            throw new IllegalArgumentException("Captura desconocida");
        }
        return new File(new File(getContext().getCacheDir(), "capturas"), segments.get(1));
    }

    @Override public String getType(Uri uri) { file(uri); return "image/png"; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("Solo lectura");
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        File image = file(uri);
        String[] columns = projection == null ? new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : projection;
        MatrixCursor cursor = new MatrixCursor(columns);
        if (image.isFile()) {
            Object[] values = new Object[columns.length];
            for (int i = 0; i < columns.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) values[i] = "Esquema.png";
                if (OpenableColumns.SIZE.equals(columns[i])) values[i] = image.length();
            }
            cursor.addRow(values);
        }
        return cursor;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String where, String[] args) { throw new UnsupportedOperationException(); }
}

package br.checklist.abts;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import org.json.JSONObject;

/** Mostra a interface (pasta assets) e cuida do que só o Android faz: compartilhar e instalar versão nova. */
public class MainActivity extends Activity {
    // Endereço reservado pelo Google para conteúdo interno de apps; nada é buscado na internet.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String APK = "application/vnd.android.package-archive";
    private WebView web;
    private long baixando = -1;
    private boolean pronta = false;
    private ValueCallback<Uri[]> escolha;
    private SharedPreferences guardado;
    private volatile int telas = 0; // versão das telas baixadas; 0 = usar as que vieram no APK

    private final BroadcastReceiver aoBaixar = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -2) == baixando) instalar(baixando);
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "UnspecifiedRegisterReceiverFlag"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        guardado = getSharedPreferences("telas", MODE_PRIVATE);
        telas = guardado.getInt("versao", 0);
        int falhas = guardado.getInt("falhas", 0);
        // telas baixadas que não abriram três vezes seguidas, ou mais antigas que o APK, são descartadas
        if (telas > 0 && (telas <= BuildConfig.VERSION_CODE || falhas >= 3)) {
            guardado.edit().putInt("versao", 0).putInt("falhas", 0).putInt("ruim", falhas >= 3 ? telas : 0).commit();
            telas = 0;
        }
        if (telas > 0) guardado.edit().putInt("falhas", falhas + 1).commit();
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Ponte(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return HOST.equals(r.getUrl().getHost()) ? arquivo(r.getUrl().getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost()); // o app nunca sai da própria tela
            }
            @Override public void onPageFinished(WebView v, String u) { pronta = true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> resposta, FileChooserParams p) {
                if (escolha != null) escolha.onReceiveValue(null);
                escolha = resposta;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolher a lista"), 1);
                } catch (Exception e) {
                    escolha.onReceiveValue(null);
                    escolha = null;
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");

        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(aoBaixar, f, Context.RECEIVER_EXPORTED);
        else registerReceiver(aoBaixar, f);
    }

    private WebResourceResponse arquivo(String caminho) {
        String nome = caminho == null ? "" : caminho.replaceFirst("^/", "");
        String tipo = nome.endsWith(".html") ? "text/html" : nome.endsWith(".css") ? "text/css"
                : nome.endsWith(".js") ? "text/javascript" : nome.endsWith(".png") ? "image/png" : "application/octet-stream";
        try {
            InputStream dados = null;
            if (telas > 0 && nome.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*")) {
                File f = new File(pasta(telas), nome);
                if (f.isFile()) dados = new FileInputStream(f);
            }
            if (dados == null) dados = getAssets().open(nome);
            return new WebResourceResponse(tipo, tipo.startsWith("text") ? "utf-8" : null, 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), dados);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private File pasta(int n) { return new File(getFilesDir(), "telas-" + n); }

    private static void apagar(File d) {
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) apagar(f);
        d.delete();
    }

    /** Grava as telas novas em uma pasta própria e só passa a usá-las se tudo foi gravado. */
    private synchronized boolean gravarTelas(int n, String json) {
        if (n <= BuildConfig.VERSION_CODE || n <= telas || n == guardado.getInt("ruim", 0)) return false;
        File d = pasta(n);
        try {
            JSONObject arquivos = new JSONObject(json).getJSONObject("arquivos");
            for (String s : new String[] {"index.html", "app.js", "dados.js", "app.css", "config.js"})
                if (!arquivos.has(s)) return false;
            apagar(d);
            if (!d.mkdirs()) return false;
            for (Iterator<String> i = arquivos.keys(); i.hasNext(); ) {
                String nome = i.next();
                if (!nome.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*")) throw new IOException(nome);
                try (FileOutputStream o = new FileOutputStream(new File(d, nome))) {
                    o.write(Base64.decode(arquivos.getString(nome), Base64.DEFAULT));
                    o.getFD().sync();
                }
            }
            if (!guardado.edit().putInt("versao", n).putInt("falhas", 1).commit()) throw new IOException("preferencias");
        } catch (Exception e) {
            apagar(d);
            return false;
        }
        int antes = telas;
        telas = n;
        if (antes > 0) apagar(pasta(antes));
        return true;
    }

    private void instalar(long id) {
        DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        Uri u = dm.getUriForDownloadedFile(id);
        if (u == null) { js("toast('O download falhou. Tente de novo.')"); return; }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(u, APK);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); } catch (Exception e) { js("toast('Abra o arquivo baixado na barra de notificações para instalar.')"); }
    }

    @Override protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido != 1 || escolha == null) return;
        Uri u = resultado == RESULT_OK && dados != null ? dados.getData() : null;
        escolha.onReceiveValue(u == null ? null : new Uri[] {u});
        escolha = null;
    }

    private void js(String codigo) { web.evaluateJavascript(codigo, null); }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        if (pronta) js("retomar()");
    }

    @Override protected void onPause() {
        js("Dados.salvarJa()");
        super.onPause();
    }

    @Override protected void onDestroy() {
        unregisterReceiver(aoBaixar);
        web.destroy();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("voltar()", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    /** Funções que a interface pode chamar. */
    private class Ponte {
        @JavascriptInterface public String versao() { return "1." + numero(); }
        @JavascriptInterface public int numero() { return Math.max(telas, BuildConfig.VERSION_CODE); }
        @JavascriptInterface public int codigo() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public void abriu() { guardado.edit().putInt("falhas", 0).apply(); }

        @JavascriptInterface public boolean trocarTelas(int n, String json) {
            if (!gravarTelas(n, json)) return false;
            runOnUiThread(() -> web.loadUrl("https://" + HOST + "/index.html"));
            return true;
        }
        /** Marca a notificação de checklist não finalizado; pede a permissão na primeira vez. */
        @JavascriptInterface public void lembrete(String id, double quando, String titulo, String texto) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 2);
                Lembrete.marcar(MainActivity.this, id, (long) quando, titulo, texto);
            });
        }
        @JavascriptInterface public void cancelarLembrete(String id) { runOnUiThread(() -> Lembrete.cancelar(MainActivity.this, id)); }
        @JavascriptInterface public String repo() { return BuildConfig.REPO; }

        @JavascriptInterface public void compartilhar(String texto) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto);
            startActivity(Intent.createChooser(i, "Compartilhar relatório"));
        }

        @JavascriptInterface public void atualizar(String url, int numero) {
            // só aceita arquivos do próprio repositório
            if (!url.startsWith("https://github.com/" + BuildConfig.REPO + "/releases/download/")) return;
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url))
                    .setTitle("Checklist ABTS, versão " + numero)
                    .setMimeType(APK)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalFilesDir(MainActivity.this, null, "checklist-abts-" + numero + ".apk");
            baixando = ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
        }
    }
}

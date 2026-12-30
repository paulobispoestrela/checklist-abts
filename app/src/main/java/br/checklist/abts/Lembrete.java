package br.checklist.abts;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

/** Notificação de checklist não finalizado. O alarme é do Android, então toca com o app fechado e sem internet. */
public class Lembrete extends BroadcastReceiver {
    private static final String CANAL = "checklist";

    private static PendingIntent alarme(Context c, String id, String titulo, String texto) {
        Intent i = new Intent(c, Lembrete.class).setData(Uri.fromParts("checklist", id, null))
                .putExtra("titulo", titulo).putExtra("texto", texto);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void marcar(Context c, String id, long quando, String titulo, String texto) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent p = alarme(c, id, titulo, texto);
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, p);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, p); // pode atrasar alguns minutos
    }

    static void cancelar(Context c, String id) {
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(alarme(c, id, "", ""));
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id, 1);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (i.getData() == null) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Checklist não finalizado", NotificationManager.IMPORTANCE_HIGH));
            b = new Notification.Builder(c, CANAL);
        } else {
            b = new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        }
        String texto = i.getStringExtra("texto");
        PendingIntent abrir = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(i.getData().getSchemeSpecificPart(), 1, b.setSmallIcon(R.drawable.ic_aviso).setColor(0xFFB3140F)
                .setContentTitle(i.getStringExtra("titulo")).setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto))
                .setContentIntent(abrir).setAutoCancel(true).build());
    }
}

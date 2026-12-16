package com.growbuddy.clock;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机自启。注意：Android 10 以后禁止后台启动 Activity，8/9 的官改系统一般还能用。 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        Intent it = new Intent(ctx, MainActivity.class);
        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(it);
    }
}

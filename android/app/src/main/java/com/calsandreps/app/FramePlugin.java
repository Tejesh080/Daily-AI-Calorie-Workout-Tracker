package com.calsandreps.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.view.Window;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The strips behind the clock and the phone's own buttons, where the page does not run under them (a browser part before version 140).
 * They start in the orange of the splash screen and the opening, take the colour of each room of the welcome, and are the app's own
 * background everywhere else (barSigns() in src/native.ts).
 */
@CapacitorPlugin(name = "Frame")
public class FramePlugin extends Plugin {

    /** What the page asked for: a colour, or null for the app's own, light or dark with the phone. Nothing before it asked. */
    private Integer colour = null;
    private boolean asked = false;

    @PluginMethod
    public void paint(PluginCall call) {
        String c = call.getString("colour", "");
        colour = c == null || c.isEmpty() ? null : Color.parseColor(c);
        asked = true;
        getActivity().runOnUiThread(() -> {
            show();
            call.resolve();
        });
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        if (asked) show();
    }

    private void show() {
        Window w = getActivity().getWindow();
        int back = colour != null ? colour : getActivity().getColor(R.color.app_background);
        w.getDecorView().setBackgroundColor(back);
        w.setStatusBarColor(back);
        w.setNavigationBarColor(colour != null ? colour : getActivity().getColor(R.color.app_navigation_bar));
    }
}

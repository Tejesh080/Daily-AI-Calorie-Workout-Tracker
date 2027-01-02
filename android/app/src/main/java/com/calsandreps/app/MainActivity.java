package com.calsandreps.app;

import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetPlugin.class); // the home screen widget's bridge (src/widget.ts); must come before super.onCreate
        registerPlugin(FramePlugin.class); // the strips behind the phone's own bars (src/native.ts)
        super.onCreate(savedInstanceState);
        if (bridge == null) return; // no WebView on this phone: Capacitor shows its own message
        // WebView is meant to report the phone's dark mode to the page from the theme's isLightTheme flag, but
        // several WebView versions ignore it and always report light. So the app tells the page itself: the
        // stylesheet switches colours on <html data-theme="dark">. Sent as soon as the page is visible (the splash
        // still covers it) and again whenever the phone switches between light and dark.
        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    sendTheme(getResources().getConfiguration());
                }

                @Override
                public void onPageLoaded(WebView webView) {
                    sendTheme(getResources().getConfiguration());
                }
            }
        );
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        sendTheme(newConfig);
    }

    private void sendTheme(Configuration config) {
        if (bridge == null || bridge.getWebView() == null) return;
        boolean dark = (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        String js = "try{document.documentElement.dataset.theme='" + (dark ? "dark" : "light") + "'}catch(e){}";
        bridge.getWebView().evaluateJavascript(js, null);
    }
}

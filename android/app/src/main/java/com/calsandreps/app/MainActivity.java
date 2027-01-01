package com.calsandreps.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetPlugin.class); // the home screen widget's bridge (src/widget.ts); must come before super.onCreate
        super.onCreate(savedInstanceState);
    }
}

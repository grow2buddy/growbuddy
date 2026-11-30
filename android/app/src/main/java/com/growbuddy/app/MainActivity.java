package com.growbuddy.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(MobileDiscoveryPlugin.class);
    registerPlugin(ScreenTimeOverlayPlugin.class);
    super.onCreate(savedInstanceState);
  }
}

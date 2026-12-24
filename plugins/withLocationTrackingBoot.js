const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const RECEIVER_NAME = '.LocationTrackingBootReceiver';
const BOOT_ACTIONS = [
  'android.intent.action.BOOT_COMPLETED',
  'android.intent.action.MY_PACKAGE_REPLACED',
  'android.intent.action.QUICKBOOT_POWERON',
  'com.htc.intent.action.QUICKBOOT_POWERON',
];

const RECEIVER_SOURCE = `package com.trellisco.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import expo.modules.location.AppForegroundedSingleton
import expo.modules.taskManager.TaskService

class LocationTrackingBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    val supported = setOf(
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      "android.intent.action.QUICKBOOT_POWERON",
      "com.htc.intent.action.QUICKBOOT_POWERON"
    )
    if (action !in supported) return

    val appContext = context.applicationContext
    val wasForegrounded = AppForegroundedSingleton.isForegrounded
    AppForegroundedSingleton.isForegrounded = true
    try {
      TaskService(appContext)
    } catch (e: Throwable) {
      Log.w("LocationTrackingBootReceiver", "Unable to restore location task", e)
    } finally {
      AppForegroundedSingleton.isForegrounded = wasForegrounded
    }
  }
}
`;

function addBootReceiver(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const permissions = manifest['uses-permission'] || [];
    if (!permissions.some((item) => item?.$?.['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED')) {
      permissions.push({ $: { 'android:name': 'android.permission.RECEIVE_BOOT_COMPLETED' } });
    }
    manifest['uses-permission'] = permissions;

    const application = manifest.application?.[0];
    if (!application) return cfg;

    const receivers = application.receiver || [];
    if (!receivers.some((item) => item?.$?.['android:name'] === RECEIVER_NAME)) {
      receivers.push({
        $: {
          'android:name': RECEIVER_NAME,
          'android:enabled': 'true',
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: BOOT_ACTIONS.map((name) => ({ $: { 'android:name': name } })),
          },
        ],
      });
    }
    application.receiver = receivers;
    return cfg;
  });
}

function writeReceiver(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const receiverDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'trellisco',
        'app',
      );
      fs.mkdirSync(receiverDir, { recursive: true });
      fs.writeFileSync(path.join(receiverDir, 'LocationTrackingBootReceiver.kt'), RECEIVER_SOURCE);
      return cfg;
    },
  ]);
}

module.exports = function withLocationTrackingBoot(config) {
  config = addBootReceiver(config);
  config = writeReceiver(config);
  return config;
};

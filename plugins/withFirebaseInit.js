const { withProjectBuildGradle, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const googleServicesClasspath = `classpath('com.google.gms:google-services:4.4.2')`;
const googleServicesPlugin = `apply plugin: "com.google.gms.google-services"`;

function addGoogleServicesClasspath(buildGradle) {
  if (buildGradle.includes(googleServicesClasspath)) return buildGradle;
  return buildGradle.replace(
    `classpath('org.jetbrains.kotlin:kotlin-gradle-plugin')`,
    `classpath('org.jetbrains.kotlin:kotlin-gradle-plugin')\n    ${googleServicesClasspath}`,
  );
}

function addGoogleServicesPlugin(appBuildGradle) {
  if (appBuildGradle.includes(googleServicesPlugin)) return appBuildGradle;
  return appBuildGradle.replace(
    `apply plugin: "com.facebook.react"`,
    `apply plugin: "com.facebook.react"\n${googleServicesPlugin}`,
  );
}

module.exports = function withFirebaseInit(config) {
  config = withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.contents) {
      cfg.modResults.contents = addGoogleServicesClasspath(cfg.modResults.contents);
    }
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.contents) {
      cfg.modResults.contents = addGoogleServicesPlugin(cfg.modResults.contents);
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const src = path.join(cfg.modRequest.projectRoot, 'google-services.json');
      const dest = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'google-services.json',
      );
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
        console.log('[withFirebaseInit] Copied google-services.json to android/app/');
      } else {
        console.warn('[withFirebaseInit] google-services.json not found at project root');
      }
      return cfg;
    },
  ]);

  return config;
};

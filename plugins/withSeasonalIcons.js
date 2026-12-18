const {
  withAndroidManifest,
  withDangerousMod,
  withXcodeProject,
} = require('expo/config-plugins');
const { generateImageAsync } = require('@expo/image-utils');
const fs = require('fs');
const path = require('path');

const ANDROID_DENSITIES = [
  { folder: 'mipmap-mdpi', size: 48 },
  { folder: 'mipmap-hdpi', size: 72 },
  { folder: 'mipmap-xhdpi', size: 96 },
  { folder: 'mipmap-xxhdpi', size: 144 },
  { folder: 'mipmap-xxxhdpi', size: 192 },
];

const isValidIconName = (name) => /^[a-z][a-z0-9_]*$/.test(name);

const readPngSize = (filePath) => {
  const png = fs.readFileSync(filePath);
  if (
    png.length < 24 ||
    png.toString('hex', 0, 8) !== '89504e470d0a1a0a'
  ) {
    throw new Error(`Seasonal icon must be a PNG image: ${filePath}`);
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
};

const collectSeasonalIcons = (projectRoot) => {
  const sourceRoot = path.join(projectRoot, 'modules', 'seasonal-icon');
  if (!fs.existsSync(sourceRoot)) return [];

  return fs.readdirSync(sourceRoot, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
    .map((entry) => {
      const name = path.basename(entry.name, path.extname(entry.name));
      if (!isValidIconName(name)) {
        console.warn(`[withSeasonalIcons] Ignoring invalid icon name: ${name}`);
        return null;
      }

      const sourcePath = path.join(sourceRoot, entry.name);
      const { width, height } = readPngSize(sourcePath);
      if (width !== height) {
        throw new Error(`Seasonal icon "${name}" must be square: ${sourcePath}`);
      }
      return { name, sourcePath };
    })
    .filter(Boolean);
};

const getIosIconContents = (projectRoot) => {
  const defaultContents = path.join(
    projectRoot,
    'app_icon',
    'ios',
    'AppIcon.appiconset',
    'Contents.json',
  );
  if (!fs.existsSync(defaultContents)) {
    throw new Error(`Could not find the existing iOS icon specification: ${defaultContents}`);
  }
  return JSON.parse(fs.readFileSync(defaultContents, 'utf8'));
};

const expectedIosSize = (image) => {
  const scale = Number(String(image.scale || '1x').replace('x', ''));
  const match = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(image.size || '');
  if (!match) return null;
  return {
    width: Math.round(Number(match[1]) * scale),
    height: Math.round(Number(match[2]) * scale),
  };
};

const generateIconImage = async (projectRoot, icon, width, height) => {
  const { source } = await generateImageAsync(
    { projectRoot },
    {
      src: icon.sourcePath,
      name: `${icon.name}-${width}x${height}.png`,
      resizeMode: 'cover',
      backgroundColor: '#ffffff',
      removeTransparency: true,
      width,
      height,
    },
  );
  return source;
};

const hasMainLauncherFilter = (intentFilter) => {
  const hasMainAction = (intentFilter.action || []).some(
    (action) => action.$?.['android:name'] === 'android.intent.action.MAIN',
  );
  const hasLauncherCategory = (intentFilter.category || []).some(
    (category) => category.$?.['android:name'] === 'android.intent.category.LAUNCHER',
  );
  return hasMainAction && hasLauncherCategory;
};

const makeLauncherIntentFilter = () => ({
  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
});

const makeActivityAlias = (name, targetActivity, icon, enabled) => ({
  $: {
    'android:name': name,
    'android:targetActivity': targetActivity,
    'android:enabled': enabled ? 'true' : 'false',
    'android:exported': 'true',
    'android:label': '@string/app_name',
    'android:icon': icon,
    'android:roundIcon': icon,
  },
  'intent-filter': [makeLauncherIntentFilter()],
});

const withSeasonalIcons = (config) => {
  config = withAndroidManifest(config, (modConfig) => {
    const seasonalIcons = collectSeasonalIcons(modConfig.modRequest.projectRoot);
    const application = modConfig.modResults.manifest.application[0];
    const mainActivity = (application.activity || []).find((activity) =>
      String(activity.$?.['android:name'] || '').endsWith('.MainActivity'),
    );
    if (!mainActivity) {
      throw new Error('[withSeasonalIcons] Could not find the Android MainActivity.');
    }

    mainActivity['intent-filter'] = (mainActivity['intent-filter'] || [])
      .filter((filter) => !hasMainLauncherFilter(filter));

    application['activity-alias'] = (application['activity-alias'] || [])
      .filter((alias) => {
        const name = alias.$?.['android:name'] || '';
        return name !== '.SeasonalIconDefault' && !name.startsWith('.SeasonalIcon_');
      });

    application['activity-alias'].push(
      makeActivityAlias(
        '.SeasonalIconDefault',
        mainActivity.$['android:name'],
        '@mipmap/ic_launcher',
        true,
      ),
      ...seasonalIcons.map((icon) =>
        makeActivityAlias(
          `.SeasonalIcon_${icon.name}`,
          mainActivity.$['android:name'],
          `@mipmap/${icon.name}`,
          false,
        ),
      ),
    );

    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const seasonalIcons = collectSeasonalIcons(projectRoot);
      const resourceRoot = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
      );
      for (const icon of seasonalIcons) {
        for (const density of ANDROID_DENSITIES) {
          const destination = path.join(resourceRoot, density.folder, `${icon.name}.png`);
          fs.mkdirSync(path.dirname(destination), { recursive: true });
          const image = await generateIconImage(
            projectRoot,
            icon,
            density.size,
            density.size,
          );
          fs.writeFileSync(destination, image);
        }
      }
      return modConfig;
    },
  ]);

  config = withXcodeProject(config, (modConfig) => {
    const seasonalIcons = collectSeasonalIcons(modConfig.modRequest.projectRoot);
    const bundleIdentifier = config.ios?.bundleIdentifier;
    let updatedBuildConfigurations = 0;
    const section = modConfig.modResults.pbxXCBuildConfigurationSection();

    Object.keys(section).forEach((key) => {
      const buildSettings = section[key]?.buildSettings;
      const productBundleIdentifier = String(
        buildSettings?.PRODUCT_BUNDLE_IDENTIFIER || '',
      ).replace(/^"|"$/g, '');
      if (productBundleIdentifier !== bundleIdentifier) return;

      if (seasonalIcons.length > 0) {
        buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES =
          JSON.stringify(seasonalIcons.map((icon) => icon.name).join(' '));
      } else {
        delete buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES;
      }
      updatedBuildConfigurations += 1;
    });

    if (seasonalIcons.length > 0 && updatedBuildConfigurations === 0) {
      throw new Error('[withSeasonalIcons] Could not find iOS app build configurations.');
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const seasonalIcons = collectSeasonalIcons(projectRoot);
      if (seasonalIcons.length === 0) return modConfig;

      const iosProjectRoot = modConfig.modRequest.platformProjectRoot;
      const appDirectories = fs.readdirSync(iosProjectRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(iosProjectRoot, entry.name))
        .filter((entry) => fs.existsSync(path.join(entry, 'Images.xcassets')));

      if (appDirectories.length !== 1) {
        throw new Error(
          `[withSeasonalIcons] Expected one iOS Images.xcassets directory, found ${appDirectories.length}.`,
        );
      }

      const iconContents = getIosIconContents(projectRoot);
      const assetCatalog = path.join(appDirectories[0], 'Images.xcassets');
      const imageSpecs = iconContents.images || [];
      const imageFilenames = [
        ...new Set(imageSpecs.map((image) => image.filename).filter(Boolean)),
      ];

      for (const icon of seasonalIcons) {
        const destination = path.join(assetCatalog, `${icon.name}.appiconset`);
        fs.mkdirSync(destination, { recursive: true });
        fs.writeFileSync(
          path.join(destination, 'Contents.json'),
          JSON.stringify(iconContents, null, 2),
        );
        const renderedImages = new Map();
        for (const filename of imageFilenames) {
          const spec = imageSpecs.find((image) => image.filename === filename);
          const size = expectedIosSize(spec);
          if (!size) {
            throw new Error(
              `[withSeasonalIcons] Could not determine dimensions for iOS icon image "${filename}".`,
            );
          }
          const sizeKey = `${size.width}x${size.height}`;
          if (!renderedImages.has(sizeKey)) {
            renderedImages.set(
              sizeKey,
              await generateIconImage(projectRoot, icon, size.width, size.height),
            );
          }
          fs.writeFileSync(
            path.join(destination, filename),
            renderedImages.get(sizeKey),
          );
        }
      }
      return modConfig;
    },
  ]);

  return config;
};

module.exports = withSeasonalIcons;

const { withProjectBuildGradle, withAppBuildGradle } = require('expo/config-plugins');

const withAndroidExcludes = (config) => {
  // Exclude bad support library dependencies from the project level
  config = withProjectBuildGradle(config, (config) => {
    if (config.modResults.language === 'groovy') {
      config.modResults.contents += `
allprojects {
    configurations.all {
        exclude group: 'com.android.support', module: 'support-compat'
        exclude group: 'com.android.support', module: 'support-core-utils'
        exclude group: 'com.android.support', module: 'support-core-ui'
        exclude group: 'com.android.support', module: 'support-media-compat'
        exclude group: 'com.android.support', module: 'support-fragment'
        exclude group: 'com.android.support', module: 'support-annotations'
        exclude group: 'com.android.support', module: 'support-v4'
        exclude group: 'com.android.support', module: 'versionedparcelable'
        exclude group: 'com.android.support', module: 'appcompat-v7'
        exclude group: 'com.android.support', module: 'customtabs'
    }
}
`;
    }
    return config;
  });

  // Resolve file collisions in the packaging phase
  config = withAppBuildGradle(config, (config) => {
    if (config.modResults.language === 'groovy') {
      const buildGradle = config.modResults.contents;
      const packagingOptionsBlock = `
    packagingOptions {
        pickFirst 'META-INF/androidx.appcompat_appcompat.version'
        pickFirst 'META-INF/androidx.appcompat_appcompat.version'
    }
`;
      if (buildGradle.includes('android {')) {
        config.modResults.contents = buildGradle.replace(/android\s*\{/, 'android {' + packagingOptionsBlock);
      }
    }
    return config;
  });

  return config;
};

module.exports = withAndroidExcludes;

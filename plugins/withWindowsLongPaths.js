const { withAppBuildGradle } = require('@expo/config-plugins');

const GRADLE_HOOK = `
// Permanent Windows MAX_PATH fix
tasks.matching { it.name.startsWith("configureCMake") }.configureEach {
    doFirst {
        def autolinking = new File(projectDir, "build/generated/autolinking/src/main/jni/Android-autolinking.cmake")
        if (autolinking.exists()) {
            def txt = autolinking.text
                .replaceAll(/set\\(CMAKE_OBJECT_PATH_MAX[^\\)]*\\)\\r?\\n?/, "")
                .replace("_autolinked_build", "_b")
            autolinking.text = "set(CMAKE_OBJECT_PATH_MAX 150)\\n" + txt
        }
        def rnCmake = new File(projectRoot, "node_modules/react-native/ReactAndroid/cmake-utils/ReactNative-application.cmake")
        if (rnCmake.exists()) {
            rnCmake.text = rnCmake.text.replaceAll(/CMAKE_OBJECT_PATH_MAX\\s+\\d+/, "CMAKE_OBJECT_PATH_MAX 150")
        }
    }
}
`;

module.exports = function withWindowsLongPaths(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('buildStagingDirectory')) {
      contents = contents.replace(
        'android {',
        'android {\n    externalNativeBuild { cmake { buildStagingDirectory = file("D:/b") } }'
      );
    }
    if (!contents.includes('Permanent Windows MAX_PATH fix')) {
      contents += GRADLE_HOOK;
    }
    cfg.modResults.contents = contents;
    return cfg;
  });
};

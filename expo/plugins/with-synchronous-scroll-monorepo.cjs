/* global require, module */
// Expo loads config plugins as CommonJS modules.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withProjectBuildGradle } = require('expo/config-plugins');

const BLOCK_START = '// @chooselife-synchronous-scroll-monorepo-start';
const BLOCK_END = '// @chooselife-synchronous-scroll-monorepo-end';

const GRADLE_SNIPPET = `
${BLOCK_START}
// @legendapp/list-synchronous-scroll reads react.reactNativeDir/package.json during
// Gradle evaluation, which defaults to expo/node_modules/react-native instead of the
// hoisted pnpm monorepo root. Resolve react-native the same way android/app/build.gradle does.
subprojects { subproject ->
  if (subproject.name == 'legendapp_list-synchronous-scroll') {
    subproject.plugins.withId('com.facebook.react') {
      def rnDir = new File(
        ["node", "--print", "require.resolve('react-native/package.json')"]
          .execute(null, rootDir)
          .text
          .trim()
      ).getParentFile().getAbsoluteFile()
      subproject.extensions.configure('react') { reactExt ->
        reactExt.reactNativeDir.set(rnDir)
      }
    }
  }
}
${BLOCK_END}
`;

module.exports = function withSynchronousScrollMonorepo(config) {
  return withProjectBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') {
      throw new Error(
        'with-synchronous-scroll-monorepo expects a Groovy android/build.gradle.',
      );
    }
    if (!config.modResults.contents.includes(BLOCK_START)) {
      config.modResults.contents += GRADLE_SNIPPET;
    }
    return config;
  });
};

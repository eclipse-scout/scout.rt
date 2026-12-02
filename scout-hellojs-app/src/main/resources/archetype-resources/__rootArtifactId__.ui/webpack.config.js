const baseConfig = require('@eclipse-scout/cli/scripts/webpack-defaults');
module.exports = (env, args) => {
  const config = baseConfig(env, args);
  return {
    entry: {
      '${simpleArtifactName}-ui': './src/main/js/index.ts'
    },
    ...baseConfig.libraryConfig(config)
  };
};

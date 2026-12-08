const config = require('./electron-builder.config.cjs')

module.exports = {
  ...config,
  appId: 'com.paopaoyo.orca-taskhub',
  productName: 'OrcaTaskHub',
  protocols: [],
  publish: null,
  // Keep the existing profile while macOS uses the product name for its Electron helpers.
  extraMetadata: { ...config.extraMetadata, productName: 'Orca TaskHub' },
  directories: { ...config.directories, output: 'dist/taskhub-local' },
  mac: {
    ...config.mac,
    timestamp: 'none',
    signIgnore: [...config.mac.signIgnore, '\\.(?:pak|br|js|css|json|map|html|md)$'],
    artifactName: 'OrcaTaskHub-macOS-${arch}.${ext}',
    extendInfo: {
      ...config.mac.extendInfo,
      CFBundleDisplayName: 'OrcaTaskHub'
    },
    fileAssociations: [],
    target: [
      { target: 'dmg', arch: ['x64', 'arm64'] },
      { target: 'zip', arch: ['x64', 'arm64'] }
    ]
  }
}

const config = require('./electron-builder.config.cjs')

module.exports = {
  ...config,
  appId: 'com.paopaoyo.orca-taskhub',
  productName: 'OrcaTaskHub',
  protocols: [],
  publish: null,
  extraMetadata: { ...config.extraMetadata, productName: 'Orca TaskHub' },
  directories: { ...config.directories, output: 'dist/taskhub-local' },
  mac: {
    ...config.mac,
    timestamp: 'none',
    signIgnore: [...config.mac.signIgnore, '\\.(?:pak|br|js|css|json|map|html|md)$'],
    artifactName: 'OrcaTaskHub-macOS-${arch}.${ext}',
    extendInfo: {
      ...config.mac.extendInfo,
      // The installed TaskHub fork already uses this name for safeStorage and its profile.
      CFBundleName: 'Orca TaskHub',
      CFBundleDisplayName: 'OrcaTaskHub'
    },
    fileAssociations: [],
    target: [
      { target: 'dmg', arch: ['x64', 'arm64'] },
      { target: 'zip', arch: ['x64', 'arm64'] }
    ]
  }
}

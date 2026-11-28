const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// On-device detector models ship as .tflite assets (solo mode runs offline).
config.resolver.assetExts.push('tflite');

module.exports = config;

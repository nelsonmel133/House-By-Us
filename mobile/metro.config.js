// lets the app share files with the website and server folders next to it
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../client/src")];
module.exports = config;

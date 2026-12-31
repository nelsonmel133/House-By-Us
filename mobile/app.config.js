// Adds Google sign-in for iPhone once IOS_URL_SCHEME is set (Android needs nothing here)
const IOS_URL_SCHEME = ""; // "com.googleusercontent.apps.xxxx" from the Firebase iOS app
module.exports = ({ config }) => ({
  ...config,
  plugins: [...config.plugins, ...(IOS_URL_SCHEME ? [["@react-native-google-signin/google-signin", { iosUrlScheme: IOS_URL_SCHEME }]] : [])],
});

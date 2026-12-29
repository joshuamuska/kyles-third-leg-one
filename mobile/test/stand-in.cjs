// Stands in for the phone-only packages. Components draw their children; everything else does nothing.
const React = require('react');
const RN = require('react-native');

const nothing = () => {};
const draw = (props) => React.createElement(RN.View, { style: props.style }, typeof props.children === 'function' ? null : props.children);
const blank = () => null;

const own = {
  __esModule: true,
  // expo-router: test/screens.test.cjs sets the page's parameters here.
  params: {},
  useLocalSearchParams: () => globalThis.pageParams ?? {},
  useIsFocused: () => true,
  useFocusEffect: nothing,
  useScrollToTop: nothing,
  useRootNavigationState: () => undefined,
  router: new Proxy({}, { get: () => nothing }),
  Stack: Object.assign(blank, { Screen: blank }),
  Redirect: blank,
  Image: blank,
  SymbolView: blank,
  WebView: blank,
  GestureDetector: draw,
  GestureHandlerRootView: draw,
  // reanimated
  useReducedMotion: () => true,
  useSharedValue: (v) => ({ value: v, get: () => v, set: nothing }),
  useAnimatedStyle: () => ({}),
  useAnimatedScrollHandler: () => nothing,
  useAnimatedSensor: () => ({ sensor: { value: {}, get: () => ({}) } }),
  cubicBezier: () => 'linear',
  withSpring: (v) => v,
  withTiming: (v) => v,
  SensorType: {},
  // storage
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
  getAllKeys: async () => [],
  multiGet: async () => [],
  multiSet: async () => {},
  getItemAsync: async () => null,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  // reanimated's Animated.View and friends, and storage, are the default export
  View: draw,
  Text: draw,
  ScrollView: draw,
  createAnimatedComponent: (C) => C,
};
const all = new Proxy(own, { get: (o, k) => (k in o ? o[k] : k === 'default' ? all : nothing), has: () => true });
module.exports = all;

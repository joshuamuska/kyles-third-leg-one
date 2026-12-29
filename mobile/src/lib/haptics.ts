import * as Haptics from 'expo-haptics';

// Small vibrations, used in only a few places. iOS skips them in Low Power Mode or with system haptics off.
const quiet = () => {};
export const tapLight = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet);
export const tapSoft = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(quiet);
export const tapFirm = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(quiet);

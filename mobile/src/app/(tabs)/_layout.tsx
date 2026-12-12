import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Palette } from '@/lib/theme';

// The tab bar at the bottom. On iOS these are real UIKit tabs with SF Symbols.
export default function Tabs() {
  const p = Palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <NativeTabs tintColor={p.accent}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>This Week</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'football', selected: 'football.fill' }} md="sports_football" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="standings">
        <NativeTabs.Trigger.Label>Standings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.number" md="leaderboard" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="news">
        <NativeTabs.Trigger.Label>News</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'newspaper', selected: 'newspaper.fill' }} md="newspaper" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="forum">
        <NativeTabs.Trigger.Label>Forum</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }}
          md="forum"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>League</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'trophy', selected: 'trophy.fill' }} md="emoji_events" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

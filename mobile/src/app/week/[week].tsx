import { Redirect, useLocalSearchParams } from 'expo-router';

// Old links (and recap notifications) point at /week/<n>; the week's games now live on This season.
export default function WeekRedirect() {
  const { week } = useLocalSearchParams<{ week: string }>();
  return <Redirect href={{ pathname: '/live', params: { week } }} />;
}

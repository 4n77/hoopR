import { Redirect } from 'expo-router';

/** App opens on GAMES. */
export default function Index() {
  return <Redirect href="/games" />;
}

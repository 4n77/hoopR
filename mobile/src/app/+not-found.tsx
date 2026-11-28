import { Redirect } from 'expo-router';

/** Unknown paths (old links, hosted previews) land on GAMES. */
export default function NotFound() {
  return <Redirect href="/games" />;
}

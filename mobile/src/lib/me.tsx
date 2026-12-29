import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

// Who's using the phone: their manager ID (so their matchup shows first and forum posts are theirs)
// and their credential, the league passcode plus their own PIN ("passcode#PIN", see supabase/pins.sql).
// The credential sits in the iOS Keychain. A passcode saved before PINs existed counts as signed out.
type Me = {
  ready: boolean;
  id: string | null;
  passcode: string;
  save: (id: string, passcode: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const WELCOMED_KEY = 'welcomed-v1';
const ID_KEY = 'me-id';
const PASS_KEY = 'league-passcode';
const secure = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

export const Ctx = createContext<Me | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(ID_KEY), secure.get(PASS_KEY)])
      .then(([i, p]) => {
        const ok = !!p && /#\d{6}$/.test(p);
        setId(ok ? i : null);
        setPasscode(ok ? p! : '');
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const save = useCallback(async (newId: string, newPass: string) => {
    await AsyncStorage.setItem(ID_KEY, newId);
    await secure.set(PASS_KEY, newPass);
    setId(newId);
    setPasscode(newPass);
  }, []);

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(ID_KEY);
    await secure.del(PASS_KEY);
    setId(null);
    setPasscode('');
  }, []);

  const value = useMemo(() => ({ ready, id, passcode, save, signOut }), [ready, id, passcode, save, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMe() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMe outside MeProvider');
  return v;
}

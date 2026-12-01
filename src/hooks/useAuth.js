import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';

export function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = ainda carregando

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => setUser(u));
    return () => unsub();
  }, []);

  async function login(email, password) {
    await signInWithEmailAndPassword(auth, email, password);
  }
  async function logout() {
    await signOut(auth);
  }

  return { user, loading: user === undefined, login, logout };
}

/** Nome de exibição da pessoa logada (usado para marcar "quem lançou"). */
export function displayNameOf(user) {
  if (!user) return '';
  return user.displayName || user.email?.split('@')[0] || 'Usuário';
}

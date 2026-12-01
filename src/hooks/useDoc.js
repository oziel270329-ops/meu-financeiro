import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export function useDoc(path, id, defaults = {}) {
  const [data, setData] = useState(defaults);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ref = doc(db, path, id);
    const unsub = onSnapshot(ref, snap => {
      setData(snap.exists() ? { ...defaults, ...snap.data() } : defaults);
      setLoading(false);
    }, err => {
      console.error(`Erro ao sincronizar "${path}/${id}":`, err);
      setLoading(false);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, id]);

  async function save(patch) {
    await setDoc(doc(db, path, id), patch, { merge: true });
  }

  return { data, loading, save };
}

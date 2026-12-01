import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';

/**
 * Assina uma coleção do Firestore em tempo real.
 * Qualquer alteração feita por você ou pela sua esposa aparece
 * automaticamente nos dois aparelhos, sem precisar recarregar a página.
 */
export function useCollection(name) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, name),
      snap => {
        setData(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      err => {
        console.error(`Erro ao sincronizar "${name}":`, err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [name]);

  async function add(item) {
    await addDoc(collection(db, name), item);
  }
  async function update(id, patch) {
    await updateDoc(doc(db, name, id), patch);
  }
  async function remove(id) {
    await deleteDoc(doc(db, name, id));
  }

  return { data, loading, add, update, remove };
}

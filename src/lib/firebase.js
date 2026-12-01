import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// ============================================================
// TODO — troque pelos dados do SEU projeto Firebase.
// No console do Firebase: Configurações do projeto > Geral >
// "Seus apps" > app da Web > SDK setup and configuration.
// Esses valores NÃO são secretos (é normal ficarem no código
// do cliente), mas o acesso real é protegido pelas regras do
// Firestore + pela lista de usuários no Authentication.
// ============================================================
const firebaseConfig = {
  apiKey: 'AIzaSyD2w5z6iQ028paP5QZ-cVXEjRBzPY8xHt8',
  authDomain: 'meu-financeiro-cc954.firebaseapp.com',
  projectId: 'meu-financeiro-cc954',
  storageBucket: 'meu-financeiro-cc954.firebasestorage.app',
  messagingSenderId: '324856152438',
  appId: '1:324856152438:web:708fcc9a708803d341fa57',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

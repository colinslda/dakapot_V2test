/*
 * Configuration Firebase
 *
 * Remplacez les valeurs ci-dessous par les vôtres. Vous trouverez
 * vos paramètres dans la console Firebase de votre projet sous
 * Paramètres du projet > Général > Vos applications. Conservez ce
 * fichier hors de vos dépôts publics si vous souhaitez cacher ces
 * informations. Les clés API Firebase peuvent être exposées car
 * elles ne permettent pas à elles seules de compromettre votre
 * projet, mais gardez vos règles de sécurité Firestore strictes.
 */

window.firebaseConfig = {
  apiKey: "VOTRE_API_KEY",
  authDomain: "VOTRE_AUTH_DOMAIN",
  projectId: "VOTRE_PROJECT_ID",
  storageBucket: "VOTRE_STORAGE_BUCKET",
  messagingSenderId: "VOTRE_MESSAGING_SENDER_ID",
  appId: "VOTRE_APP_ID"
};

// Initialisation Firebase
firebase.initializeApp(window.firebaseConfig);
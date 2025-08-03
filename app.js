/*
 * Fichier principal de l'application DaCapo.
 *
 * Ce script gère l'authentification, la navigation entre les pages
 * (Répertoire, Métronome, Agenda, Matériel), l'interaction avec
 * Firestore ainsi que les fonctionnalités spécifiques comme le
 * métronome et l'accordeur A=442Hz.
 */

(() => {
  // Sélecteurs des éléments du DOM
  const loginContainer = document.getElementById('login-container');
  const appContainer = document.getElementById('app-container');
  const signInForm = document.getElementById('sign-in-form');
  const signUpForm = document.getElementById('sign-up-form');
  const loginBtn = document.getElementById('login-btn');
  const signupBtn = document.getElementById('signup-btn');
  const loginEmailInput = document.getElementById('login-email');
  const loginPasswordInput = document.getElementById('login-password');
  const signupEmailInput = document.getElementById('signup-email');
  const signupPasswordInput = document.getElementById('signup-password');
  const loginError = document.getElementById('login-error');
  const signupError = document.getElementById('signup-error');
  const showSignupLink = document.getElementById('show-signup');
  const showLoginLink = document.getElementById('show-login');
  const headerTitle = document.getElementById('header-title');
  const logoutBtn = document.getElementById('logout-btn');
  const content = document.getElementById('content');
  const bottomNav = document.getElementById('bottom-nav');

  // Références Firebase
  const auth = firebase.auth();
  const db = firebase.firestore();

  // Variables globales
  let currentUser = null;
  let metronome = null;
  let tuner = null;

  /**
   * Affiche le formulaire d'inscription et masque celui de connexion.
   */
  function showSignup() {
    signInForm.style.display = 'none';
    signUpForm.style.display = 'flex';
    loginError.textContent = '';
    signupError.textContent = '';
  }

  /**
   * Affiche le formulaire de connexion et masque celui d'inscription.
   */
  function showLogin() {
    signInForm.style.display = 'flex';
    signUpForm.style.display = 'none';
    loginError.textContent = '';
    signupError.textContent = '';
  }

  /**
   * Affiche un message d'erreur dans l'élément ciblé.
   * @param {HTMLElement} element
   * @param {string} message
   */
  function showError(element, message) {
    element.textContent = message;
  }

  /**
   * Initialise la page après connexion: charge la première page et attache
   * des écouteurs pour la navigation.
   */
  function initAppForUser(user) {
    currentUser = user;
    loginContainer.style.display = 'none';
    appContainer.style.display = 'flex';
    // Attacher listeners de navigation
    bottomNav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadPage(btn.dataset.page);
      });
    });
    // Déconnexion
    logoutBtn.addEventListener('click', () => {
      auth.signOut();
    });
    // Charger la page initiale
    loadPage('repertoire');
    // Enregistrer le service worker si pris en charge
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch((err) => {
        console.error('SW registration failed:', err);
      });
    }
  }

  /**
   * Déconnecte l'utilisateur et réinitialise l'interface.
   */
  function resetApp() {
    currentUser = null;
    loginContainer.style.display = 'flex';
    appContainer.style.display = 'none';
    headerTitle.textContent = 'Répertoire';
    content.innerHTML = '';
    bottomNav.querySelectorAll('.nav-item').forEach((btn) => btn.classList.remove('active'));
    // Nettoyer les instances éventuelles du métronome ou du tuner
    if (metronome) {
      metronome.stop();
      metronome = null;
    }
    if (tuner) {
      tuner.stop();
      tuner = null;
    }
  }

  /**
   * Ajoute un document dans une sous-collection de l'utilisateur.
   * @param {string} collectionName
   * @param {Object} data
   * @returns {Promise<firebase.firestore.DocumentReference>}
   */
  function addUserDoc(collectionName, data) {
    return db.collection('users').doc(currentUser.uid).collection(collectionName).add(data);
  }

  /**
   * Récupère les documents d'une sous-collection de l'utilisateur, triés par un champ.
   * @param {string} collectionName
   * @param {string} [orderField]
   * @returns {Promise<Array>} tableau d'objets {id, ...}
   */
  async function getUserDocs(collectionName, orderField) {
    let ref = db.collection('users').doc(currentUser.uid).collection(collectionName);
    if (orderField) {
      ref = ref.orderBy(orderField);
    }
    const snapshot = await ref.get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  /**
   * Supprime un document d'une sous-collection de l'utilisateur.
   * @param {string} collectionName
   * @param {string} docId
   */
  function deleteUserDoc(collectionName, docId) {
    return db.collection('users').doc(currentUser.uid).collection(collectionName).doc(docId).delete();
  }

  /**
   * Met à jour un document d'une sous-collection de l'utilisateur.
   * @param {string} collectionName
   * @param {string} docId
   * @param {Object} data
   */
  function updateUserDoc(collectionName, docId, data) {
    return db.collection('users').doc(currentUser.uid).collection(collectionName).doc(docId).update(data);
  }

  /**
   * Gestionnaire de navigation: charge la page souhaitée et met à jour le nav.
   * @param {string} page
   */
  function loadPage(page) {
    // Nettoyer barre nav
    bottomNav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === page);
    });
    // Arrêter éventuels processus en cours
    if (metronome) {
      metronome.stop();
      metronome = null;
    }
    if (tuner) {
      tuner.stop();
      tuner = null;
    }
    switch (page) {
      case 'repertoire':
        headerTitle.textContent = 'Répertoire';
        renderRepertoire();
        break;
      case 'metronome':
        headerTitle.textContent = 'Métronome';
        renderMetronome();
        break;
      case 'agenda':
        headerTitle.textContent = 'Agenda';
        renderAgenda();
        break;
      case 'materiel':
        headerTitle.textContent = 'Matériel';
        renderMateriel();
        break;
      default:
        headerTitle.textContent = '';
        content.innerHTML = '';
        break;
    }
  }

  /**
   * Affiche la page Répertoire avec la liste des pièces et un formulaire d'ajout.
   */
  async function renderRepertoire() {
    content.innerHTML = '';
    const pieces = await getUserDocs('pieces', 'createdAt');
    // Bouton pour afficher/masquer le formulaire d'ajout
    const addBtn = document.createElement('button');
    addBtn.className = 'primary-btn';
    addBtn.textContent = 'Ajouter une pièce';
    content.appendChild(addBtn);
    // Conteneur du formulaire d'ajout
    const formContainer = document.createElement('div');
    formContainer.style.display = 'none';
    content.appendChild(formContainer);
    addBtn.addEventListener('click', () => {
      formContainer.style.display = formContainer.style.display === 'none' ? 'block' : 'none';
    });
    // Construire le formulaire d'ajout
    formContainer.innerHTML = '';
    const form = document.createElement('div');
    form.className = 'form';
    form.innerHTML = `
      <div class="form-group">
        <label for="piece-title">Titre</label>
        <input type="text" id="piece-title" placeholder="Titre de la pièce" required>
      </div>
      <div class="form-group">
        <label for="piece-composer">Compositeur</label>
        <input type="text" id="piece-composer" placeholder="Nom du compositeur">
      </div>
      <div class="form-group">
        <label for="piece-notes">Notes</label>
        <textarea id="piece-notes" placeholder="Commentaires, doigtés, ..."></textarea>
      </div>
      <div class="form-actions">
        <button class="secondary-btn" id="cancel-piece">Annuler</button>
        <button class="primary-btn" id="save-piece">Enregistrer</button>
      </div>
    `;
    formContainer.appendChild(form);
    // Gestion du formulaire
    form.querySelector('#cancel-piece').addEventListener('click', () => {
      formContainer.style.display = 'none';
      form.reset();
    });
    form.querySelector('#save-piece').addEventListener('click', async () => {
      const title = form.querySelector('#piece-title').value.trim();
      const composer = form.querySelector('#piece-composer').value.trim();
      const notes = form.querySelector('#piece-notes').value.trim();
      if (!title) return;
      await addUserDoc('pieces', {
        title,
        composer,
        notes,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      loadPage('repertoire');
    });
    // Liste des pièces
    const list = document.createElement('ul');
    list.className = 'list';
    pieces.forEach((piece) => {
      const item = document.createElement('li');
      item.className = 'list-item';
      const info = document.createElement('div');
      const title = document.createElement('h3');
      title.textContent = piece.title;
      const comp = document.createElement('p');
      comp.textContent = piece.composer || '';
      info.appendChild(title);
      info.appendChild(comp);
      item.appendChild(info);
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Supprimer';
      deleteBtn.addEventListener('click', async () => {
        await deleteUserDoc('pieces', piece.id);
        loadPage('repertoire');
      });
      item.appendChild(deleteBtn);
      list.appendChild(item);
    });
    content.appendChild(list);
  }

  /**
   * Classe gérant le métronome avec Web Audio API.
   */
  class Metronome {
    constructor(container) {
      this.audioCtx = null;
      this.isPlaying = false;
      this.tempo = 60; // BPM
      this.currentBeat = 0;
      this.nextNoteTime = 0;
      this.lookahead = 25.0;
      this.scheduleAheadTime = 0.1;
      this.timerID = null;
      this.container = container;
      // Créer visuel
      this.visualBar = container.querySelector('.metronome-bar');
      this.tempoDisplay = container.querySelector('.tempo-display');
    }
    initAudio() {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
    }
    nextNote() {
      const secondsPerBeat = 60.0 / this.tempo;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % 4;
    }
    scheduleNote(time) {
      const osc = this.audioCtx.createOscillator();
      const envelope = this.audioCtx.createGain();
      // Accent sur le premier temps
      osc.frequency.value = this.currentBeat === 0 ? 1000 : 800;
      envelope.gain.value = 1;
      envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      osc.connect(envelope);
      envelope.connect(this.audioCtx.destination);
      osc.start(time);
      osc.stop(time + 0.05);
      // Mise à jour visuelle
      setTimeout(() => {
        this.visualBar.style.width = '100%';
        // Revenir à 0% un peu plus tard
        setTimeout(() => {
          this.visualBar.style.transition = 'none';
          this.visualBar.style.width = '0%';
          // reset transition property for next beat
          setTimeout(() => {
            this.visualBar.style.transition = 'width 0.05s linear';
          }, 20);
        }, 50);
      }, (time - this.audioCtx.currentTime) * 1000);
    }
    scheduler() {
      while (this.nextNoteTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
        this.scheduleNote(this.nextNoteTime);
        this.nextNote();
      }
      this.timerID = setTimeout(() => this.scheduler(), this.lookahead);
    }
    start() {
      if (this.isPlaying) return;
      this.initAudio();
      this.isPlaying = true;
      this.nextNoteTime = this.audioCtx.currentTime + 0.05;
      this.scheduler();
    }
    stop() {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      clearTimeout(this.timerID);
      this.visualBar.style.width = '0%';
    }
    setTempo(bpm) {
      this.tempo = Math.max(30, Math.min(240, bpm));
      if (this.tempoDisplay) this.tempoDisplay.textContent = this.tempo;
    }
  }

  /**
   * Classe gérant le son A=442Hz pour l'accordeur.
   */
  class Tuner {
    constructor(button) {
      this.button = button;
      this.audioCtx = null;
      this.oscillator = null;
      this.playing = false;
    }
    start() {
      if (this.playing) return;
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      this.oscillator = this.audioCtx.createOscillator();
      this.oscillator.frequency.value = 442;
      this.oscillator.type = 'sine';
      this.oscillator.connect(this.audioCtx.destination);
      this.oscillator.start();
      this.playing = true;
      this.button.textContent = 'Arrêter 442 Hz';
    }
    stop() {
      if (!this.playing) return;
      this.oscillator.stop();
      this.oscillator.disconnect();
      this.playing = false;
      this.button.textContent = 'Jouer A=442 Hz';
    }
    toggle() {
      if (this.playing) {
        this.stop();
      } else {
        this.start();
      }
    }
  }

  /**
   * Affiche la page Métronome avec son interface et ses contrôles.
   */
  function renderMetronome() {
    content.innerHTML = '';
    const container = document.createElement('div');
    container.className = 'metronome-container';
    container.innerHTML = `
      <div class="tempo-display">60</div>
      <input type="range" class="tempo-slider" min="30" max="240" value="60">
      <div class="metronome-controls">
        <button class="decrease-tempo">-</button>
        <button class="start-stop">Démarrer</button>
        <button class="increase-tempo">+</button>
      </div>
      <div class="metronome-visual"><div class="metronome-bar"></div></div>
      <div class="tuner-controls">
        <button class="tuner-btn">Jouer A=442 Hz</button>
      </div>
    `;
    content.appendChild(container);
    // Initialiser métronome
    metronome = new Metronome(container);
    metronome.setTempo(60);
    // Contrôles
    const slider = container.querySelector('.tempo-slider');
    const decreaseBtn = container.querySelector('.decrease-tempo');
    const increaseBtn = container.querySelector('.increase-tempo');
    const startStopBtn = container.querySelector('.start-stop');
    slider.addEventListener('input', (e) => {
      const bpm = parseInt(e.target.value, 10);
      metronome.setTempo(bpm);
    });
    decreaseBtn.addEventListener('click', () => {
      const bpm = Math.max(30, metronome.tempo - 1);
      slider.value = bpm;
      metronome.setTempo(bpm);
    });
    increaseBtn.addEventListener('click', () => {
      const bpm = Math.min(240, metronome.tempo + 1);
      slider.value = bpm;
      metronome.setTempo(bpm);
    });
    startStopBtn.addEventListener('click', () => {
      if (metronome.isPlaying) {
        metronome.stop();
        startStopBtn.textContent = 'Démarrer';
      } else {
        metronome.start();
        startStopBtn.textContent = 'Arrêter';
      }
    });
    // Accordeur
    const tunerBtn = container.querySelector('.tuner-btn');
    tuner = new Tuner(tunerBtn);
    tunerBtn.addEventListener('click', () => tuner.toggle());
  }

  /**
   * Affiche la page Agenda : liste des concerts et formulaire d'ajout.
   */
  async function renderAgenda() {
    content.innerHTML = '';
    const events = await getUserDocs('events', 'datetime');
    // Bouton d'ajout
    const addBtn = document.createElement('button');
    addBtn.className = 'primary-btn';
    addBtn.textContent = 'Ajouter un événement';
    content.appendChild(addBtn);
    const formContainer = document.createElement('div');
    formContainer.style.display = 'none';
    content.appendChild(formContainer);
    addBtn.addEventListener('click', () => {
      formContainer.style.display = formContainer.style.display === 'none' ? 'block' : 'none';
    });
    // Formulaire
    formContainer.innerHTML = `
      <div class="form-group">
        <label for="event-title">Titre</label>
        <input type="text" id="event-title" placeholder="Nom du concert / événement">
      </div>
      <div class="form-group">
        <label for="event-date">Date et heure</label>
        <input type="datetime-local" id="event-date">
      </div>
      <div class="form-actions">
        <button class="secondary-btn" id="cancel-event">Annuler</button>
        <button class="primary-btn" id="save-event">Enregistrer</button>
      </div>
    `;
    formContainer.querySelector('#cancel-event').addEventListener('click', () => {
      formContainer.style.display = 'none';
    });
    formContainer.querySelector('#save-event').addEventListener('click', async () => {
      const title = formContainer.querySelector('#event-title').value.trim();
      const dateStr = formContainer.querySelector('#event-date').value;
      if (!title || !dateStr) return;
      const timestamp = firebase.firestore.Timestamp.fromDate(new Date(dateStr));
      await addUserDoc('events', {
        title,
        datetime: timestamp,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      loadPage('agenda');
    });
    // Liste des événements
    const list = document.createElement('ul');
    list.className = 'list';
    events.forEach((event) => {
      const li = document.createElement('li');
      li.className = 'list-item';
      const info = document.createElement('div');
      const titleEl = document.createElement('h3');
      titleEl.textContent = event.title;
      const dateEl = document.createElement('p');
      if (event.datetime && event.datetime.toDate) {
        const date = event.datetime.toDate();
        dateEl.textContent = date.toLocaleString('fr-CH', { dateStyle: 'medium', timeStyle: 'short' });
      }
      dateEl.className = 'agenda-date';
      info.appendChild(titleEl);
      info.appendChild(dateEl);
      li.appendChild(info);
      const del = document.createElement('button');
      del.textContent = 'Supprimer';
      del.addEventListener('click', async () => {
        await deleteUserDoc('events', event.id);
        loadPage('agenda');
      });
      li.appendChild(del);
      list.appendChild(li);
    });
    content.appendChild(list);
  }

  /**
   * Affiche la page Matériel : liste de matériel/accessoires et formulaire d'ajout.
   */
  async function renderMateriel() {
    content.innerHTML = '';
    const items = await getUserDocs('items', 'createdAt');
    // Bouton d'ajout
    const addBtn = document.createElement('button');
    addBtn.className = 'primary-btn';
    addBtn.textContent = 'Ajouter un article';
    content.appendChild(addBtn);
    const formContainer = document.createElement('div');
    formContainer.style.display = 'none';
    content.appendChild(formContainer);
    addBtn.addEventListener('click', () => {
      formContainer.style.display = formContainer.style.display === 'none' ? 'block' : 'none';
    });
    formContainer.innerHTML = `
      <div class="form-group">
        <label for="item-name">Article</label>
        <input type="text" id="item-name" placeholder="Cordes, partitions, accessoires...">
      </div>
      <div class="form-actions">
        <button class="secondary-btn" id="cancel-item">Annuler</button>
        <button class="primary-btn" id="save-item">Enregistrer</button>
      </div>
    `;
    formContainer.querySelector('#cancel-item').addEventListener('click', () => {
      formContainer.style.display = 'none';
    });
    formContainer.querySelector('#save-item').addEventListener('click', async () => {
      const name = formContainer.querySelector('#item-name').value.trim();
      if (!name) return;
      await addUserDoc('items', {
        name,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      loadPage('materiel');
    });
    // Liste des articles
    const list = document.createElement('ul');
    list.className = 'list';
    items.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'list-item';
      const nameEl = document.createElement('h3');
      nameEl.textContent = item.name;
      li.appendChild(nameEl);
      const del = document.createElement('button');
      del.textContent = 'Supprimer';
      del.addEventListener('click', async () => {
        await deleteUserDoc('items', item.id);
        loadPage('materiel');
      });
      li.appendChild(del);
      list.appendChild(li);
    });
    content.appendChild(list);
  }

  // ==================== AUTHENTIFICATION ====================
  // Changement de formulaire
  showSignupLink.addEventListener('click', (e) => {
    e.preventDefault();
    showSignup();
  });
  showLoginLink.addEventListener('click', (e) => {
    e.preventDefault();
    showLogin();
  });
  // Connexion
  loginBtn.addEventListener('click', () => {
    const email = loginEmailInput.value.trim();
    const password = loginPasswordInput.value.trim();
    loginError.textContent = '';
    if (!email || !password) {
      showError(loginError, 'Veuillez saisir votre email et votre mot de passe');
      return;
    }
    auth.signInWithEmailAndPassword(email, password)
      .catch((err) => {
        showError(loginError, err.message);
      });
  });
  // Inscription
  signupBtn.addEventListener('click', () => {
    const email = signupEmailInput.value.trim();
    const password = signupPasswordInput.value.trim();
    signupError.textContent = '';
    if (!email || !password) {
      showError(signupError, 'Veuillez saisir un email et un mot de passe');
      return;
    }
    auth.createUserWithEmailAndPassword(email, password)
      .catch((err) => {
        showError(signupError, err.message);
      });
  });
  // Sur changement d'état d'authentification
  auth.onAuthStateChanged((user) => {
    if (user) {
      initAppForUser(user);
    } else {
      resetApp();
    }
  });
})();
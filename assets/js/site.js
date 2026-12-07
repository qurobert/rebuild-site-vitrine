/* Rebuild Info.C : site vitrine V0
   - lit data/stock.json (exemple pour l'instant, export de la caisse plus tard)
   - filtre par usage, ouvre le passeport d'une pièce (lien direct : /#RIC-0118 pour les QR codes)
   - envoie la demande de réservation 48 h à reserver.php (mail à la boutique) */
(function () {
  'use strict';

  var stock = [];
  var usage = 'tous';
  var courant = null;

  var grille = document.getElementById('grille');
  var compteur = document.getElementById('compteur');
  var fiche = document.getElementById('fiche');
  var vuePasseport = document.getElementById('vue-passeport');
  var vueResa = document.getElementById('vue-reservation');
  var form = document.getElementById('form-reservation');
  var msg = document.getElementById('message-form');
  var btnEnvoyer = document.getElementById('btn-envoyer');
  var dernierDeclencheur = null;

  document.getElementById('annee').textContent = new Date().getFullYear();

  function eur(n) {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  }

  function el(tag, attrs, enfants) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'texte') e.textContent = attrs[k];
      else if (k === 'classe') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (enfants || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  function visibles() {
    return stock.filter(function (a) {
      return a.statut !== 'vendu' && (usage === 'tous' || (a.usages || []).indexOf(usage) >= 0);
    });
  }

  function carte(a) {
    var photo = el('div', { classe: 'photo' });
    if (a.photo) photo.appendChild(el('img', { src: a.photo, alt: a.nom, loading: 'lazy' }));
    else photo.textContent = 'Photo à venir';

    var etiquettes = el('div', { classe: 'etiquettes' }, [
      el('span', { classe: 'etiquette', texte: a.etat }),
      a.grade ? el('span', { classe: 'etiquette plein', texte: 'Grade ' + a.grade }) : null,
      a.statut === 'reserve' ? el('span', { classe: 'etiquette reserve', texte: 'Réservé' }) : null
    ]);

    var bouton = el('button', { classe: 'btn btn-contour', type: 'button', texte: 'Voir le passeport' });
    bouton.addEventListener('click', function () { ouvrir(a, bouton); });

    return el('article', { classe: 'carte-piece' }, [
      photo, etiquettes,
      el('h3', { texte: a.nom }),
      el('p', { classe: 'detail', texte: a.detail }),
      a.ideal_pour ? el('p', { classe: 'ideal', texte: a.ideal_pour }) : null,
      el('div', { classe: 'prix', texte: eur(a.prix) }),
      bouton
    ]);
  }

  function afficher() {
    var liste = visibles();
    grille.textContent = '';
    if (!liste.length) {
      grille.appendChild(el('p', { classe: 'vide', texte: 'Rien pour cet usage en ce moment. Passez nous voir, le stock bouge chaque semaine.' }));
    }
    liste.forEach(function (a) { grille.appendChild(carte(a)); });
    compteur.textContent = liste.length + ' pièce' + (liste.length > 1 ? 's' : '') + ' en boutique';
  }

  document.querySelectorAll('.puce').forEach(function (b) {
    b.addEventListener('click', function () {
      usage = b.getAttribute('data-usage');
      document.querySelectorAll('.puce').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      afficher();
    });
  });

  /* ---------- Passeport ---------- */
  function remplir(a) {
    var valeurs = { ref: a.ref, nom: a.nom, serie_fin: a.serie_fin || '----', tests: a.tests || '', garantie: a.garantie || '', prixTxt: eur(a.prix) };
    fiche.querySelectorAll('[data-champ]').forEach(function (n) { n.textContent = valeurs[n.getAttribute('data-champ')] || ''; });
    var frise = document.getElementById('frise');
    frise.textContent = '';
    (a.historique || []).forEach(function (h) {
      frise.appendChild(el('li', {}, [
        el('span', { classe: 'point', 'aria-hidden': 'true' }),
        el('div', {}, [el('p', { classe: 'mono', texte: h.date }), el('p', { texte: h.texte })])
      ]));
    });
    var reservable = a.statut === 'disponible';
    var btn = document.getElementById('btn-reserver');
    btn.disabled = !reservable;
    btn.textContent = reservable ? 'Réserver 48 h' : 'Déjà réservé';
    document.getElementById('note-reserve').textContent = reservable
      ? 'Réservation gratuite, paiement et retrait en boutique. Le QR code de l’étiquette en magasin ouvre cette même fiche.'
      : 'Cette pièce est réservée par un autre client. Elle revient en vente si elle n’est pas retirée sous 48 h.';
  }

  function montrer(vue) {
    vuePasseport.hidden = vue !== 'passeport';
    vueResa.hidden = vue !== 'reservation';
  }

  function ouvrir(a, declencheur) {
    courant = a;
    dernierDeclencheur = declencheur || null;
    remplir(a);
    montrer('passeport');
    if (!fiche.open) fiche.showModal();
    if (location.hash !== '#' + a.ref) history.replaceState(null, '', '#' + a.ref);
  }

  function fermer() { if (fiche.open) fiche.close(); }

  fiche.addEventListener('close', function () {
    if (/^#RIC-/i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    if (dernierDeclencheur) dernierDeclencheur.focus();
  });
  fiche.addEventListener('click', function (e) { if (e.target === fiche) fermer(); });
  fiche.querySelector('[data-fermer]').addEventListener('click', fermer);

  document.getElementById('btn-reserver').addEventListener('click', function () {
    form.reset();
    msg.hidden = true;
    btnEnvoyer.disabled = false;
    btnEnvoyer.hidden = false;
    document.getElementById('champ-ref').value = courant.ref;
    montrer('reservation');
    form.querySelector('input[name="nom"]').focus();
  });
  document.getElementById('btn-retour').addEventListener('click', function () { montrer('passeport'); });

  /* ---------- Envoi de la réservation ---------- */
  function message(texte, ok) {
    msg.textContent = texte;
    msg.className = 'message ' + (ok ? 'ok' : 'erreur');
    msg.hidden = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = new FormData(form);
    if (!String(d.get('nom') || '').trim() || String(d.get('telephone') || '').replace(/\D/g, '').length < 9) {
      return message('Merci d’indiquer votre nom et un numéro de téléphone valide.', false);
    }
    if (!d.get('accord')) return message('Merci de cocher la case d’accord pour que l’on puisse vous recontacter.', false);

    btnEnvoyer.disabled = true;
    btnEnvoyer.textContent = 'Envoi…';
    fetch(form.action, { method: 'POST', body: d, headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (rep) {
        if (rep.ok) {
          message(rep.message || 'C’est noté ! On vous confirme la réservation très vite.', true);
          btnEnvoyer.hidden = true;
        } else {
          message(rep.message || 'L’envoi n’a pas fonctionné. Appelez-nous ou passez en boutique.', false);
        }
      })
      .catch(function () { message('Pas de connexion. Réessayez dans un instant ou appelez-nous.', false); })
      .then(function () { btnEnvoyer.disabled = false; btnEnvoyer.textContent = 'Confirmer la réservation'; });
  });

  /* ---------- Chargement ---------- */
  function depuisLeLien() {
    var ref = decodeURIComponent(location.hash.slice(1)).toUpperCase();
    if (!/^RIC-/.test(ref)) return;
    var a = stock.filter(function (x) { return x.ref.toUpperCase() === ref && x.statut !== 'vendu'; })[0];
    if (a) ouvrir(a);
  }

  fetch('data/stock.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      stock = data.articles || [];
      if (data.exemple) document.getElementById('avert-exemple').hidden = false;
      afficher();
      depuisLeLien();
    })
    .catch(function () {
      compteur.textContent = '';
      grille.textContent = '';
      grille.appendChild(el('p', { classe: 'vide', texte: 'Le stock n’a pas pu être chargé. Réessayez plus tard ou passez en boutique.' }));
    });

  window.addEventListener('hashchange', depuisLeLien);
})();

/* En-tête : menu mobile, ombre au défilement, rubrique en cours surlignée */
(function () {
  'use strict';
  var entete = document.querySelector('.entete');
  var bouton = document.querySelector('.burger');
  var nav = document.getElementById('menu');
  if (!entete || !bouton || !nav) return;

  function basculer(ouvrir) {
    entete.classList.toggle('ouvert', ouvrir);
    bouton.setAttribute('aria-expanded', ouvrir ? 'true' : 'false');
    bouton.setAttribute('aria-label', ouvrir ? 'Fermer le menu' : 'Ouvrir le menu');
  }
  bouton.addEventListener('click', function () {
    basculer(bouton.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) basculer(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && entete.classList.contains('ouvert')) { basculer(false); bouton.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (entete.classList.contains('ouvert') && !entete.contains(e.target)) basculer(false);
  });

  function ombre() { entete.classList.toggle('defile', window.scrollY > 8); }
  window.addEventListener('scroll', ombre, { passive: true });
  ombre();

  if (!('IntersectionObserver' in window)) return;
  var liens = {};
  nav.querySelectorAll('a[href^="#"]:not(.nav-cta)').forEach(function (a) { liens[a.getAttribute('href').slice(1)] = a; });
  var visibles = {};
  var obs = new IntersectionObserver(function (entrees) {
    entrees.forEach(function (en) { visibles[en.target.id] = en.isIntersecting; });
    var actif = null;
    Object.keys(liens).forEach(function (id) { if (!actif && visibles[id]) actif = id; });
    Object.keys(liens).forEach(function (id) { liens[id].classList.toggle('actif', id === actif); });
  }, { rootMargin: '-40% 0px -55% 0px' });
  Object.keys(liens).forEach(function (id) {
    var s = document.getElementById(id);
    if (s) obs.observe(s);
  });
})();

/* « Ouvrir le plan » : Plans sur iPhone / iPad / Mac, Google Maps ailleurs (app si installée). */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var apple = /iPhone|iPad|iPod|Macintosh/.test(ua) && !/Android/.test(ua);
  if (!apple) return;
  document.querySelectorAll('.lien-plan[data-adresse]').forEach(function (a) {
    a.href = 'https://maps.apple.com/?q=' + encodeURIComponent(a.getAttribute('data-adresse'));
  });
})();

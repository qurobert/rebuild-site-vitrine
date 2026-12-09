/* Rebuild Info.C : site vitrine V0
   - lit data/stock.json (exemple pour l'instant, export de la caisse plus tard)
   - filtre par usage, ouvre le passeport d'une pièce (lien direct : /#RIC-0118 pour les QR codes)
   - envoie la demande de réservation 48 h à reserver.php (mail à la boutique) */
(function () {
  'use strict';

  var REF = /^(RIC|RB|PREPA)-/; // références publiques (lien direct / QR code de l'étiquette)
  var stock = [];
  var achatLeboncoin = false; // vitrine provisoire : achat via l'annonce Leboncoin, pas de réservation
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
    var acheter = document.getElementById('btn-acheter');
    var note = document.getElementById('note-reserve');
    var lien = /^https:\/\/(www\.)?leboncoin\.fr\//.test(a.lien_achat || '') ? a.lien_achat : '';
    if (achatLeboncoin) {
      btn.hidden = true;
      acheter.hidden = !lien;
      if (lien) acheter.href = lien;
      note.textContent = lien
        ? 'Achat et paiement sécurisés via Leboncoin, remise en main propre ou envoi.'
        : 'Bientôt en vente. Le QR code de l’étiquette en magasin ouvre cette même fiche.';
      return;
    }
    btn.hidden = false;
    acheter.hidden = true;
    btn.disabled = !reservable;
    btn.textContent = reservable ? 'Réserver 48 h' : 'Déjà réservé';
    note.textContent = reservable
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
    if (REF.test(decodeURIComponent(location.hash.slice(1)).toUpperCase())) history.replaceState(null, '', location.pathname + location.search);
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
    if (!REF.test(ref)) return;
    var a = stock.filter(function (x) { return x.ref.toUpperCase() === ref && x.statut !== 'vendu'; })[0];
    if (a) ouvrir(a);
  }

  fetch('data/stock.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      stock = data.articles || [];
      achatLeboncoin = data.achat === 'leboncoin';
      if (achatLeboncoin) {
        var intro = document.getElementById('txt-reserver');
        if (intro) intro.textContent = 'Chaque machine est en vente sur Leboncoin : achat sécurisé, en main propre ou envoi.';
        var encart = document.getElementById('encart-reserver');
        if (encart) encart.hidden = true;
        var prix = document.getElementById('txt-prix');
        if (prix) prix.textContent = 'Prix';
      }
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

  var liens = [];
  nav.querySelectorAll('a[href^="#"]:not(.nav-cta)').forEach(function (a) {
    var s = document.getElementById(a.getAttribute('href').slice(1));
    if (s) liens.push({ lien: a, section: s });
  });
  if (!liens.length) return;
  var force = null, forceJusqua = 0;
  function marquer(a) { liens.forEach(function (l) { l.lien.classList.toggle('actif', l.lien === a); }); }
  // Rubrique en cours : la dernière dont le haut a passé le premier tiers de l'écran.
  function calculer() {
    if (force && Date.now() < forceJusqua) { marquer(force); return; }
    force = null;
    var ligne = window.innerHeight * 0.33, actif = null;
    liens.forEach(function (l) {
      var r = l.section.getBoundingClientRect();
      if (r.top <= ligne && r.bottom > 90) actif = l.lien;
    });
    var bas = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (bas) actif = liens[liens.length - 1].lien;
    marquer(actif);
  }
  // Au clic, on garde la rubrique cliquée pendant le défilement animé.
  liens.forEach(function (l) {
    l.lien.addEventListener('click', function () { force = l.lien; forceJusqua = Date.now() + 1200; marquer(l.lien); });
  });
  var attente = false;
  window.addEventListener('scroll', function () {
    if (attente) return; attente = true;
    requestAnimationFrame(function () { attente = false; calculer(); });
  }, { passive: true });
  window.addEventListener('resize', calculer);
  calculer();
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

/* Estimation de reprise : lit data/reprise.json (fourchettes publiées depuis la caisse),
   puis demande d'estimation précise envoyée à estimer.php. */
(function () {
  'use strict';
  var bloc = document.getElementById('estimateur');
  if (!bloc) return;

  var selCat = document.getElementById('est-cat');
  var blocModele = document.getElementById('est-bloc-modele');
  var champModele = document.getElementById('est-modele');
  var liste = document.getElementById('est-modeles');
  var aideModele = document.getElementById('est-aide-modele');
  var btnPasTrouve = document.getElementById('est-pas-trouve');
  var blocGammes = document.getElementById('est-gammes');
  var listeGammes = document.getElementById('est-liste-gammes');
  var blocEtat = document.getElementById('est-bloc-etat');
  var etatsEl = document.getElementById('est-etats');
  var resultat = document.getElementById('est-resultat');
  var prixEl = document.getElementById('est-prix');
  var precision = document.getElementById('est-precision');

  var dlg = document.getElementById('dlg-estimation');
  var form = document.getElementById('form-estimation');
  var msg = document.getElementById('est-message');
  var btnEnvoyer = document.getElementById('est-envoyer');

  var donnees = { etats: [], modeles: [], gammes: [] };
  var choix = { modele: null, gamme: null, etat: null };

  function norm(t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function libelleEtat(code) {
    var e = donnees.etats.filter(function (x) { return x.code === code; })[0];
    return e ? e.libelle : '';
  }

  function radio(nom, valeur, titre, detail) {
    var lab = document.createElement('label');
    lab.className = 'choix';
    var inp = document.createElement('input');
    inp.type = 'radio'; inp.name = nom; inp.value = valeur;
    var txt = document.createElement('span');
    var t = document.createElement('strong'); t.textContent = titre;
    txt.appendChild(t);
    if (detail) { var d = document.createElement('span'); d.textContent = detail; txt.appendChild(d); }
    lab.appendChild(inp); lab.appendChild(txt);
    return lab;
  }

  function categories() {
    var vues = {};
    donnees.modeles.concat(donnees.gammes).forEach(function (x) { vues[x.categorie] = true; });
    return Object.keys(vues).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }

  function remplirCategories() {
    categories().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; selCat.appendChild(o);
    });
    var autre = document.createElement('option');
    autre.value = '__autre'; autre.textContent = 'Autre matériel'; selCat.appendChild(autre);
  }

  function remplirEtats() {
    var sel = document.getElementById('est-f-etat');
    donnees.etats.forEach(function (e) {
      etatsEl.appendChild(radio('est-etat', e.code, e.libelle, e.detail));
      var o = document.createElement('option'); o.value = e.code; o.textContent = e.libelle; sel.appendChild(o);
    });
  }

  function surCategorie() {
    var cat = selCat.value;
    choix = { modele: null, gamme: null, etat: choix.etat };
    champModele.value = '';
    liste.textContent = '';
    listeGammes.textContent = '';
    aideModele.textContent = '';
    blocGammes.hidden = true;
    blocModele.hidden = !cat || cat === '__autre';
    if (!cat || cat === '__autre') { majResultat(); return; }

    var modeles = donnees.modeles.filter(function (m) { return m.categorie === cat; });
    modeles.forEach(function (m) {
      var o = document.createElement('option'); o.value = m.modele; liste.appendChild(o);
    });
    donnees.gammes.filter(function (g) { return g.categorie === cat; }).forEach(function (g, i) {
      listeGammes.appendChild(radio('est-gamme', String(i), g.gamme, g.exemples ? 'Ex. ' + g.exemples : ''));
    });
    champModele.hidden = modeles.length === 0;
    btnPasTrouve.hidden = modeles.length === 0 || listeGammes.children.length === 0;
    if (!modeles.length) montrerGammes();
    majResultat();
  }

  function gammesDeLaCategorie() {
    return donnees.gammes.filter(function (g) { return g.categorie === selCat.value; });
  }

  function montrerGammes() {
    blocGammes.hidden = false;
    btnPasTrouve.hidden = true;
    if (!listeGammes.children.length) {
      aideModele.textContent = 'Pas encore de fourchette pour ce type de matériel : demandez une estimation précise, c’est gratuit.';
    }
  }

  function surModele() {
    var saisi = norm(champModele.value);
    choix.modele = donnees.modeles.filter(function (m) {
      return m.categorie === selCat.value && norm(m.modele) === saisi;
    })[0] || null;
    if (choix.modele) {
      choix.gamme = null;
      blocGammes.querySelectorAll('input').forEach(function (i) { i.checked = false; });
      aideModele.textContent = '';
    } else if (saisi.length >= 3) {
      aideModele.textContent = 'Ce modèle n’est pas encore dans notre base. Choisissez sa gamme, ou demandez une estimation précise.';
      montrerGammes();
    } else {
      aideModele.textContent = '';
    }
    majResultat();
  }

  function eurosTxt(n) { return n.toLocaleString('fr-FR') + ' €'; }

  function majResultat() {
    var source = choix.modele || choix.gamme;
    blocEtat.hidden = !source;
    if (!source || !choix.etat || !source.prix || !source.prix[choix.etat]) { resultat.hidden = true; return; }
    var f = source.prix[choix.etat];
    resultat.hidden = false;
    if (f[1] <= 5) {
      prixEl.textContent = 'Reprise symbolique';
      precision.textContent = 'On peut le recycler gratuitement, ou vous faire une offre après test s’il contient des pièces utiles.';
    } else {
      prixEl.textContent = f[0] === f[1] ? 'Environ ' + eurosTxt(f[0]) : 'Entre ' + eurosTxt(f[0]) + ' et ' + eurosTxt(f[1]);
      precision.textContent = choix.modele
        ? 'D’après nos derniers rachats de ' + choix.modele.modele + ', état « ' + libelleEtat(choix.etat).toLowerCase() + ' ».'
        : 'Fourchette large pour cette gamme : le prix exact dépend du modèle. Demandez une estimation précise.';
    }
  }

  selCat.addEventListener('change', surCategorie);
  champModele.addEventListener('input', surModele);
  btnPasTrouve.addEventListener('click', function () { montrerGammes(); listeGammes.querySelector('input') && listeGammes.querySelector('input').focus(); });
  listeGammes.addEventListener('change', function (e) {
    choix.gamme = gammesDeLaCategorie()[parseInt(e.target.value, 10)] || null;
    if (choix.gamme) choix.modele = null;
    majResultat();
  });
  etatsEl.addEventListener('change', function (e) { choix.etat = e.target.value; majResultat(); });

  /* ---------- Demande d'estimation précise ---------- */
  function message(texte, ok) {
    msg.textContent = texte; msg.className = 'message ' + (ok ? 'ok' : 'erreur'); msg.hidden = false;
  }

  document.getElementById('est-demande').addEventListener('click', function () {
    form.reset();
    msg.hidden = true;
    btnEnvoyer.hidden = false; btnEnvoyer.disabled = false;
    var cat = selCat.value && selCat.value !== '__autre' ? selCat.value : '';
    document.getElementById('est-f-categorie').value = cat;
    document.getElementById('est-f-modele').value = choix.modele ? choix.modele.modele : champModele.value.trim();
    document.getElementById('est-f-etat').value = choix.etat || '';
    document.getElementById('est-fourchette').value = resultat.hidden ? '' : prixEl.textContent;
    dlg.showModal();
    var vide = [].filter.call(form.querySelectorAll('#est-f-categorie, #est-f-modele, [name=nom]'), function (i) { return !i.value; })[0];
    (vide || form.querySelector('[name=description]')).focus();
  });
  dlg.querySelector('[data-fermer]').addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = new FormData(form);
    if (!String(d.get('categorie') || '').trim() || !String(d.get('modele') || '').trim()) {
      return message('Indiquez le type de matériel et son modèle.', false);
    }
    if (!String(d.get('nom') || '').trim() || String(d.get('telephone') || '').replace(/\D/g, '').length < 9) {
      return message('Merci d’indiquer votre nom et un numéro de téléphone valide.', false);
    }
    var photo = d.get('photo');
    if (photo && photo.size > 8 * 1024 * 1024) return message('La photo dépasse 8 Mo. Choisissez-en une plus légère.', false);
    if (!d.get('accord')) return message('Merci de cocher la case d’accord pour que l’on puisse vous répondre.', false);

    btnEnvoyer.disabled = true; btnEnvoyer.textContent = 'Envoi…';
    fetch(form.action, { method: 'POST', body: d, headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (rep) {
        if (rep.ok) { message(rep.message || 'C’est envoyé ! On vous répond très vite.', true); btnEnvoyer.hidden = true; }
        else message(rep.message || 'L’envoi n’a pas fonctionné. Appelez-nous ou passez en boutique.', false);
      })
      .catch(function () { message('Pas de connexion. Réessayez dans un instant.', false); })
      .then(function () { btnEnvoyer.disabled = false; btnEnvoyer.textContent = 'Envoyer ma demande'; });
  });

  /* ---------- Chargement ---------- */
  fetch('data/reprise.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      donnees = { etats: data.etats || [], modeles: data.modeles || [], gammes: data.gammes || [] };
      if (data.exemple) document.getElementById('avert-reprise').hidden = false;
      remplirCategories();
      remplirEtats();
    })
    .catch(function () {
      selCat.closest('.est-etape').hidden = true;
      var p = document.createElement('p');
      p.className = 'est-aide';
      p.textContent = 'L’estimation en ligne est indisponible pour le moment. Demandez une estimation précise : on vous répond vite.';
      selCat.closest('.est-etape').after(p);
    });
})();

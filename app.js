'use strict';

const $ = selector => document.querySelector(selector);
const bild = nummer => 'assets/fund-' + String(nummer).padStart(2, '0') + '.svg';
const buchPfad = './Antikes%20Sammelsurium.pdf';
const istAppleMobil = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const iosSchritte = $('#schritte').innerHTML;
const androidSchritte = '<li>Öffne diese Seite in <strong>Chrome</strong> und tippe auf das <strong>Dreipunkt-Menü</strong>.</li><li>Wähle <strong>„App installieren“</strong> oder öffne <strong>„Zum Startbildschirm hinzufügen“</strong> bzw. <strong>„Installieren und verknüpfen“</strong> und dann <strong>„Installieren“</strong>.</li><li>Öffne <strong>Fundschicht</strong> über das neue App-Symbol.</li>';
let plattform = /Android/i.test(navigator.userAgent) ? 'android' : 'ios';
let installPrompt;
function plattformZeigen(wahl) {
  plattform = wahl;
  for (const id of ['ios', 'android']) $('#'+id).setAttribute('aria-pressed', String(wahl === id));
  $('#schritte').innerHTML = wahl === 'ios' ? iosSchritte : androidSchritte;
  $('#install-button').hidden = !installPrompt || (wahl !== 'android' && /Android/i.test(navigator.userAgent));
}
for (const id of ['ios', 'android']) $('#'+id).onclick = () => plattformZeigen(id);
plattformZeigen(plattform);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  plattformZeigen(plattform);
});
$('#install-button').onclick = async () => {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  plattformZeigen(plattform);
  await prompt.prompt();
  await prompt.userChoice;
};
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  plattformZeigen(plattform);
});

function cacheStand(text, zustand) {
  const status = $('#cache-status');
  status.textContent = text;
  status.className = 'cache-status ' + zustand;
  $('#app-cache').textContent = text;
  $('#app-cache').hidden = !document.documentElement.classList.contains('installiert') || zustand === 'ready';
}
async function offlineEinrichten() {
  if (!window.isSecureContext || !('serviceWorker' in navigator) || location.protocol === 'file:') {
    cacheStand('Zum Installieren diese Seite über HTTPS oder auf localhost öffnen.', 'error');
    return;
  }
  cacheStand('Die 24 Funde werden für unterwegs gespeichert …', 'loading');
  try {
    const warKontrolliert = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (warKontrolliert) location.reload();
    }, {once:true});
    const reg = await navigator.serviceWorker.register('./sw.js');
    const worker = reg.installing || reg.waiting;
    if (worker) {
      await new Promise((resolve, reject) => {
        const check = () => {
          if (worker.state === 'activated') resolve();
          if (worker.state === 'redundant') reject(new Error('Installation fehlgeschlagen'));
        };
        worker.addEventListener('statechange', check);
        check();
      });
    }
    await navigator.serviceWorker.ready;
    cacheStand('Offline bereit · Alle 24 Funde sind auf diesem Gerät.', 'ready');
  } catch {
    cacheStand('Offline-Paket unvollständig. Bitte mit Internetverbindung neu laden.', 'error');
  }
}
offlineEinrichten();

const farben = ['#8d6652','#906d52','#956851','#94614c','#a16f4d','#84624f','#626366','#3e5355'];
const geheimnisse = {
  1: ['katze','Die Grabungskatze zählt als Aufsicht. Sie hat sich selbst eingetragen.'],
  2: ['ente','Die Badeente ist laut Fundzettel wasserdicht. Die Datierung leider auch.'],
  4: ['schnecke','Ritter Schneckbert verteidigt den Fußweg. Die Belagerung dauert an.'],
  10: ['maus','Die Ledermaus darf ins Magazin. Die echte Maus hat Hausverbot.'],
  15: ['katze','Mäusebeauftragte des Kornspeichers. Bezahlung in Naturalien.'],
  20: ['ente','Diese Ente sucht den Euphrat. Sie hat sich um zwei Schichten verschwommen.'],
  24: ['blinder-passagier','Frohes Fest! Die Besatzung sucht seit Türchen 2 ihr E.T.-Spiel.']
};
const dialog = $('#blatt');
const schacht = $('#schacht');
let offen = new Set();
let speicher = '';
let gestartet = false;
let fahrt, meldungsTimer, mitternacht;
let fokusDanach;
let markierterFund = 0;

// Eine Saison reicht vom 1. Dezember bis vor den nächsten 1. Dezember.
// Geöffnete Funde bleiben nach Weihnachten lesbar. Neue Türchen öffnen im Dezember.
function schluessel(heute) {
  if (demomode) return 'fundschicht.demo.v1';
  const jahr = heute.getFullYear() - (heute.getMonth() === 11 ? 0 : 1);
  return 'fundschicht.advent.' + jahr + '.v1';
}
function freigegeben(tag, heute = new Date()) {
  if (tag === 25) return debug_present || (heute.getMonth() === 11 && heute.getDate() >= 25);
  return demomode || (heute.getMonth() === 11 && tag <= heute.getDate());
}
function liesStand() {
  const neu = new Set();
  try {
    const liste = JSON.parse(localStorage.getItem(speicher) || '[]');
    if (Array.isArray(liste)) for (const n of liste) if (Number.isInteger(n) && n >= 1 && n <= 25) neu.add(n);
  } catch { /* Auch bei deaktiviertem Speicher kann man in dieser Sitzung graben. */ }
  return neu;
}
function saisonPruefen() {
  const key = schluessel(new Date());
  if (key !== speicher) {
    speicher = key;
    offen = liesStand();
    markierterFund = 0;
    if (dialog.open) dialog.close();
  }
}
function speichere(tag) {
  for (const n of liesStand()) offen.add(n);
  offen.add(tag);
  try { localStorage.setItem(speicher, JSON.stringify([...offen])); }
  catch { melden('Dein Gerät erlaubt gerade nur das Speichern für diese Sitzung.'); }
}
function melden(text) {
  clearTimeout(meldungsTimer);
  const el = $('#meldung');
  el.textContent = text;
  meldungsTimer = setTimeout(() => { el.textContent = ''; }, 4500);
}
function bauWelt() {
  for (const [index, name] of schichten.entries()) {
    const gruppe = funde.filter(f => f.schicht === index);
    const layer = document.createElement('section');
    layer.className = 'layer';
    layer.style.setProperty('--soil', farben[index]);
    layer.style.setProperty('--texture', 'url(assets/boden-'+index+'.svg)');
    layer.innerHTML = '<header class="layer-head"><h2>'+name+'</h2><span>Schicht '+String(index+1).padStart(2,'0')+'</span></header>';
    for (const [position, fund] of gruppe.entries()) {
      const row = document.createElement('div');
      row.className = 'excavate';
      const zeichnung = position === 0 || (gruppe.length > 3 && position === 3);
      if (zeichnung) row.innerHTML = '<img class="relic-land" src="assets/schicht-'+index+'.svg" alt="">';
      if (position < gruppe.length - 1) {
        const kurve = position % 2 ? 'M100 0C100 40 0 60 0 100' : 'M0 0C0 40 100 60 100 100';
        row.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" class="spur" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="'+kurve+'" fill="none" stroke="#f8d69c88" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>');
      }
      const button = document.createElement('button');
      button.className = 'door';
      button.id = 'tag-'+fund.tag;
      button.onclick = () => waehleFund(fund);
      row.append(button);
      if (geheimnisse[fund.tag]) {
        const [motiv, text] = geheimnisse[fund.tag];
        const ei = document.createElement('button');
        ei.className = 'ufo';
        ei.setAttribute('aria-label', 'Kleines Detail am Grubenrand untersuchen');
        ei.innerHTML = '<img src="assets/'+motiv+'.svg" alt="">';
        ei.onclick = () => melden(text);
        row.append(ei);
      }
      layer.append(row);
    }
    schacht.append(layer);
  }
}
function zeichneTueren() {
  saisonPruefen();
  for (const fund of funde) {
    const el = $('#tag-'+fund.tag);
    const frei = freigegeben(fund.tag);
    const gefunden = offen.has(fund.tag);
    const hinweis = gefunden && fund.tag === markierterFund;
    el.className = 'door' + (gefunden ? ' open' : frei ? '' : ' locked') + (hinweis ? ' discovered' : '');
    el.setAttribute('aria-label', gefunden ? fund.tag+'. Dezember, '+fund.objekt+' untersuchen' :
      fund.tag+'. Dezember, '+(frei ? 'Türchen freilegen' : 'noch verschlossen'));
    el.innerHTML = '<span class="day">'+String(fund.tag).padStart(2,'0')+'</span>' +
      (gefunden ? '<img src="'+bild(fund.tag)+'" alt="">'+(hinweis ? '<span class="hint">Fund antippen ↗</span>' : '') :
        '<span class="detail">'+(frei ? 'Dez' : 'gesperrt')+'</span>');
  }
  const geschenk = $('#tag-25');
  const ausgepackt = offen.has(25);
  const bereit = ausgepackt || freigegeben(25);
  geschenk.classList.toggle('locked', !bereit);
  geschenk.classList.toggle('unwrapped', ausgepackt);
  geschenk.setAttribute('aria-label', '25. Dezember, '+(ausgepackt ? 'Geschenk ansehen' : bereit ? 'Geschenk öffnen' : 'Geschenk noch verschlossen'));
  geschenk.querySelector('.present-action').textContent = ausgepackt ? 'Geschenk ansehen' : bereit ? 'Geschenk öffnen' : 'Öffnet am 25. Dezember';
  $('#zaehler').textContent = offen.size+'/25';
  const fundzahl = [...offen].filter(tag => tag <= 24).length;
  $('#abschluss').textContent = fundzahl === 24 ? 'Alle 24 Funde geborgen. Frohes Fest!' : 'Ende des Grabungsschnitts';
}
function waehleFund(fund) {
  saisonPruefen();
  if (offen.has(fund.tag)) return zeigeEintrag(fund);
  if (!freigegeben(fund.tag)) {
    zeichneTueren();
    return melden('Dieses Türchen öffnet sich am '+fund.tag+'. Dezember.');
  }
  speichere(fund.tag);
  markierterFund = fund.tag;
  zeichneTueren();
  melden(fund.objekt+' freigelegt. Tippe auf den Fund.');
}
function zeigeDialog(inhalt, fokus) {
  stoppeFahrt();
  fokusDanach = fokus;
  $('#blatt-inhalt').innerHTML = inhalt;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('#schliessen').focus({preventScroll:true});
}
function zeigeEintrag(fund) {
  markierterFund = 0;
  zeichneTueren();
  const inhalt = '<div class="plate"><img src="'+bild(fund.tag)+'" alt="Illustration: '+fund.objekt+'"></div>'+
    '<article class="entry"><p class="index">'+fund.tag+'. Dezember · '+schichten[fund.schicht]+'</p>'+
    '<h2 id="blatt-titel">'+fund.titel+'</h2><p class="location">'+fund.ort+'</p><p class="story">'+fund.text+'</p>'+
    '<a class="source" href="'+fund.url+'" target="_blank" rel="noopener noreferrer">'+fund.quelle+'</a>'+
    '<small class="net">Quelle zum Weiterlesen · Internet erforderlich</small></article>';
  zeigeDialog(inhalt, dialog.open ? $('#fundbuch') : $('#tag-'+fund.tag));
}
function zeigeGeschenk() {
  saisonPruefen();
  if (!offen.has(25) && !freigegeben(25)) {
    zeichneTueren();
    return melden('Dein Weihnachtsgeschenk öffnet sich am 25. Dezember.');
  }
  const erstmalig = !offen.has(25) || debug_present;
  speichere(25);
  zeichneTueren();
  const fokus = dialog.open ? $('#fundbuch') : $('#tag-25');
  zeigeDialog('<section class="present-sheet'+(erstmalig ? ' is-unwrapping' : ' is-unwrapped')+'">'+
    '<div class="present-stage" aria-hidden="true"><span class="present-rays"></span>'+
    '<span class="present-spark spark-one"></span><span class="present-spark spark-two"></span><span class="present-spark spark-three"></span><span class="present-spark spark-four"></span>'+
    '<span class="present-book"><span>Antikes<br>Sammelsurium</span><img src="assets/skarabaeus.svg" alt=""></span>'+
    '<span class="present-art"><span class="present-box"></span><span class="present-lid"><span class="present-bow"></span></span></span></div>'+
    '<div class="present-message"><h2 id="blatt-titel">Das Buch, das alles inspiriert hat....</h2>'+
    '<button type="button" class="source book-download" disabled>PDF wird vorbereitet …</button>'+
    '<p class="book-save-hint"></p>'+
    '<a class="book-preview" href="'+buchPfad+'" target="_blank" rel="noopener" hidden>PDF öffnen</a>'+
    '<p class="book-status" role="status">Die PDF wird für dich vorbereitet …</p></div></section>', fokus);
  pruefeBuch(dialog.querySelector('.present-message'));
}
async function pruefeBuch(inhalt) {
  const status = inhalt.querySelector('.book-status');
  const button = inhalt.querySelector('.book-download');
  const hinweis = inhalt.querySelector('.book-save-hint');
  const vorschau = inhalt.querySelector('.book-preview');
  try {
    const response = await fetch(buchPfad);
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error('PDF fehlt');
    const blob = await response.blob();
    if (await blob.slice(0,5).text() !== '%PDF-') throw new Error('Ungültige PDF');
    if (!button.isConnected) return;
    const datei = new File([blob], 'Antikes Sammelsurium.pdf', {type:'application/pdf'});
    const teilen = istAppleMobil && typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' && navigator.canShare({files:[datei]});
    button.textContent = istAppleMobil ? 'PDF auf dem iPhone speichern' : 'Antikes Sammelsurium.pdf herunterladen';
    hinweis.textContent = istAppleMobil ? 'Wähle im Teilen-Menü „In Dateien sichern“ und anschließend „Sichern“.' : '';
    if (istAppleMobil && !teilen) {
      hinweis.textContent = 'Öffne die PDF und wähle dort „Teilen“ → „In Dateien sichern“.';
      vorschau.hidden = false;
    }
    // Prepare the file ahead of the tap so iOS retains the required user activation.
    button.onclick = async () => {
      if (teilen) {
        button.disabled = true;
        try {
          await navigator.share({files:[datei]});
        } catch (error) {
          if (error.name !== 'AbortError') {
            hinweis.textContent = 'Öffne die PDF und wähle dort „Teilen“ → „In Dateien sichern“.';
            vorschau.hidden = false;
          }
        } finally { button.disabled = false; }
        return;
      }
      const url = URL.createObjectURL(datei);
      const link = document.createElement('a');
      link.href = url;
      link.download = datei.name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    button.disabled = false;
    status.textContent = 'Dein Buch ist zum Speichern bereit.';
    if ('caches' in window) {
      const lokal = await caches.match(new URL(buchPfad, location.href).href).catch(() => null);
      if (lokal) status.textContent = 'Dein Buch ist auch offline verfügbar.';
    }
  } catch {
    button.disabled = true;
    button.textContent = 'PDF gerade nicht verfügbar';
    status.textContent = navigator.onLine ? 'Die PDF ist noch nicht verfügbar. Bitte versuche es später erneut.' : 'Bitte lade das Buch einmal mit Internetverbindung, damit es auch offline verfügbar ist.';
  }
}
$('#tag-25').onclick = zeigeGeschenk;
function zeigeFundbuch() {
  zeichneTueren();
  const felder = funde.map(f => '<button data-tag="'+f.tag+'" class="'+(offen.has(f.tag)?'found':'')+'" aria-label="Tag '+f.tag+', '+(offen.has(f.tag)?f.objekt+' lesen':'zur Grabungsstelle')+'">'+f.tag+'</button>').join('')+
    '<button data-tag="25" class="catalog-present '+(offen.has(25)?'found':'')+'" aria-label="Tag 25, Weihnachtsgeschenk">25</button>';
  zeigeDialog('<section class="catalog"><h2 id="blatt-titel">Fundbuch</h2><p>'+offen.size+' von 25 entdeckt'+(demomode?' · Demomodus':'')+'</p><p>Grüne Nummern öffnen deinen Fundbericht. Helle Nummern führen zur Grabungsstelle. Die 25 öffnet dein Weihnachtsgeschenk.</p><div class="catalog-grid">'+felder+'</div></section>', $('#fundbuch'));
  for (const el of dialog.querySelectorAll('[data-tag]')) el.onclick = () => {
    const tag = Number(el.dataset.tag);
    if (tag === 25) return zeigeGeschenk();
    if (offen.has(tag)) return zeigeEintrag(funde[tag-1]);
    fokusDanach = $('#tag-'+tag);
    dialog.close();
    zumTag(tag);
  };
}
$('#fundbuch').onclick = zeigeFundbuch;
$('#schliessen').onclick = () => dialog.close();
dialog.addEventListener('click', ev => {
  if (ev.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) dialog.close();
});
dialog.addEventListener('close', () => fokusDanach?.focus({preventScroll:true}));

function stoppeFahrt() {
  clearTimeout(fahrt?.timer);
  cancelAnimationFrame(fahrt?.frame);
  fahrt = null;
}
function fahreZu(ziel, dauer, pause=0) {
  stoppeFahrt();
  const tour = {};
  fahrt = tour;
  tour.timer = setTimeout(() => {
    const start = scrollY;
    const distanz = Math.max(0, Math.min(document.documentElement.scrollHeight-innerHeight, ziel())) - start;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      scrollTo(0, start+distanz);
      stoppeFahrt();
      return;
    }
    const beginn = performance.now();
    function schritt(t) {
      if (fahrt !== tour) return;
      const p = Math.min(1, (t-beginn)/dauer);
      scrollTo(0, start + distanz * p*p*(3-2*p));
      if (p < 1) tour.frame = requestAnimationFrame(schritt);
      else fahrt = null;
    }
    tour.frame = requestAnimationFrame(schritt);
  },pause);
}
function zumTag(tag, start=false) {
  const el = $('#tag-'+tag);
  fahreZu(() => scrollY+el.getBoundingClientRect().top-innerHeight*.46, start ? Math.min(5900,1900+tag*155) : 850, start ? 1000 : 0);
}
for (const art of ['touchstart','pointerdown','wheel','keydown']) window.addEventListener(art,stoppeFahrt,{capture:true,passive:true});
$('#nach-oben').onclick = () => fahreZu(() => 0,950);
function auftakt() {
  stoppeFahrt();
  if (dialog.open) dialog.close();
  scrollTo(0,0);
  zeichneTueren();
  const naechster = funde.find(f => !offen.has(f.tag));
  if (naechster) zumTag(naechster.tag,true);
  else if (!offen.has(25)) zumTag(25,true);
}
function tageswechsel() {
  clearTimeout(mitternacht);
  const morgen = new Date();
  morgen.setHours(24,0,0,30);
  mitternacht = setTimeout(() => {
    zeichneTueren();
    if (dialog.open && dialog.querySelector('.catalog')) zeigeFundbuch();
    tageswechsel();
  }, morgen - Date.now());
}
function appStart() {
  if (gestartet) return;
  gestartet = true;
  bauWelt();
  auftakt();
  tageswechsel();
}
if (appAnsicht) appStart();
matchMedia('(display-mode: standalone)').addEventListener('change', e => {
  document.documentElement.classList.toggle('installiert', e.matches || navigator.standalone === true);
  if (e.matches) appStart();
});
window.addEventListener('storage', e => {
  if (gestartet && (e.key === speicher || e.key === null)) {
    offen = liesStand();
    zeichneTueren();
    if (dialog.open && dialog.querySelector('.catalog')) zeigeFundbuch();
  }
});
let warVersteckt = false;
let zurQuelle = false;
document.addEventListener('click', e => { if (e.target.closest('.source, .book-preview')) zurQuelle = true; });
document.addEventListener('visibilitychange', () => {
  if (!gestartet) return;
  if (document.hidden) { warVersteckt = true; stoppeFahrt(); }
  else if (warVersteckt) {
    warVersteckt = false;
    if (zurQuelle) { zurQuelle = false; zeichneTueren(); }
    else auftakt();
    tageswechsel();
  }
});
window.addEventListener('pageshow', e => { if (gestartet && e.persisted) auftakt(); });

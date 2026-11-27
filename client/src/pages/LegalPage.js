// ============================================
// LegalPage — Privacy policy and Terms of use
// The text is in Italian (the service is run from Italy); English and
// French visitors see a short note above it. The variable parts (who
// runs the site, contact address, providers) come from config/legal.js:
// a missing value is shown as "[da completare]", never invented.
//
// NB: this text describes what the code really does. It is a starting
// point, not legal advice: have it checked if in doubt.
// ============================================

import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getTranslation } from '../locales/translations';
import usePageMeta from '../hooks/usePageMeta';
import { LEGAL, legalIsComplete } from '../config/legal';
import '../styles/LegalPage.css';

// A value from config/legal.js, or a visible placeholder
const V = ({ value }) =>
  value ? <>{value}</> : <mark className="legal-todo">[da completare]</mark>;

const Email = () =>
  LEGAL.contactEmail
    ? <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
    : <V value="" />;

const Privacy = () => (
  <>
    <p>
      Questa informativa spiega quali dati personali tratta UbuntuHub, perché e con quali
      diritti per te, ai sensi degli articoli 13 e 14 del Regolamento (UE) 2016/679 («GDPR»).
    </p>

    <h2>1. Titolare del trattamento</h2>
    <p>
      <V value={LEGAL.controllerName} />, <V value={LEGAL.controllerCity} />.
      Per qualsiasi domanda sulla privacy: <Email />.
    </p>

    <h2>2. Quali dati trattiamo</h2>
    <ul>
      <li>
        <strong>Dati dell'account</strong>: nome, cognome, indirizzo email e password. La password
        non viene mai salvata in chiaro, ma solo come impronta cifrata (bcrypt). Facoltativi:
        numero di telefono e foto del profilo.
      </li>
      <li>
        <strong>Accesso con Google</strong>: se scegli questa opzione, Google ci comunica nome,
        indirizzo email (verificato), foto del profilo e un identificativo del tuo account Google.
        Non riceviamo la tua password Google.
      </li>
      <li>
        <strong>Contenuti che pubblichi</strong>: le schede delle attività (nome, descrizione,
        indirizzo e posizione sulla mappa, contatti, orari, immagini, profili social) e le
        recensioni (voto e testo). Questi contenuti sono <strong>pubblici</strong>: le recensioni
        mostrano il tuo nome e cognome.
      </li>
      <li><strong>Preferiti</strong>: le attività che salvi, visibili solo a te.</li>
      <li>
        <strong>Dati tecnici</strong>: indirizzo IP e informazioni sulle richieste, registrati dal
        server per la sicurezza (ad esempio per limitare i tentativi di accesso ripetuti).
      </li>
    </ul>

    <h2>3. Cookie e memoria del browser</h2>
    <p>
      UbuntuHub <strong>non usa cookie di profilazione né strumenti di analisi o pubblicità</strong>.
      Nel tuo browser salviamo solo ciò che serve al funzionamento: il token di accesso (per
      restare collegato) e la lingua scelta. Il pulsante «Accedi con Google» è fornito da Google,
      che può impostare propri cookie tecnici secondo la propria informativa.
    </p>

    <h2>4. Perché li trattiamo (finalità e basi giuridiche)</h2>
    <ul>
      <li>
        Fornire il servizio: creare l'account, pubblicare schede e recensioni, salvare i preferiti,
        inviarti email di servizio (benvenuto, esito del controllo di una scheda) — esecuzione del
        servizio che hai richiesto (art. 6.1.b GDPR).
      </li>
      <li>
        Proteggere la piattaforma e moderare i contenuti: sicurezza, prevenzione di abusi e
        manipolazioni, rimozione di contenuti non conformi — legittimo interesse (art. 6.1.f GDPR).
      </li>
      <li>Rispettare eventuali obblighi di legge (art. 6.1.c GDPR).</li>
    </ul>
    <p>Non vendiamo i tuoi dati e non li usiamo per pubblicità.</p>

    <h2>5. A chi vengono comunicati (fornitori)</h2>
    <p>Per funzionare, UbuntuHub si appoggia ad alcuni fornitori che trattano dati per nostro conto o in modo autonomo:</p>
    <ul>
      <li><strong>Hosting</strong>: <V value={LEGAL.hosting} />.</li>
      <li><strong>Cloudinary</strong>: archiviazione delle immagini caricate.</li>
      <li><strong>Invio delle email</strong>: <V value={LEGAL.emailProvider} />.</li>
      <li><strong>Google</strong>: accesso con Google e caratteri tipografici (Google Fonts).</li>
      <li>
        <strong>OpenStreetMap Foundation</strong>: le mappe e la ricerca degli indirizzi
        (Nominatim). Quando digiti un indirizzo per una scheda, il testo viene inviato a questo
        servizio per trovarne la posizione.
      </li>
      <li><strong>jsDelivr e cdnjs</strong>: distribuzione di caratteri e risorse grafiche.</li>
    </ul>
    <p>
      Questi servizi ricevono, come minimo, l'indirizzo IP del tuo dispositivo. Alcuni hanno sede
      fuori dall'Unione europea: in questi casi il trasferimento avviene sulla base delle garanzie
      previste dagli articoli 44 e seguenti del GDPR (ad esempio decisioni di adeguatezza o
      clausole contrattuali tipo), come indicato da ciascun fornitore.
    </p>

    <h2>6. Per quanto tempo</h2>
    <ul>
      <li>I dati dell'account, finché l'account esiste.</li>
      <li>
        Quando l'account viene eliminato, vengono eliminati anche le tue recensioni e i tuoi
        preferiti. Le schede delle attività vanno eliminate prima dell'account.
      </li>
      <li>I registri tecnici del server, per non più di {LEGAL.logRetentionDays} giorni.</li>
    </ul>

    <h2>7. I tuoi diritti</h2>
    <p>
      Puoi chiedere in ogni momento di accedere ai tuoi dati, correggerli, cancellarli, limitarne il
      trattamento, riceverli in un formato leggibile (portabilità) od opporti al trattamento basato
      sul legittimo interesse. Puoi modificare i tuoi dati ed eliminare l'account direttamente dal tuo
      profilo («Elimina account»); per tutto il resto scrivi a <Email />. Rispondiamo entro un mese.
    </p>
    <p>
      Hai anche il diritto di presentare un reclamo al Garante per la protezione dei dati personali
      (<a href="https://www.garanteprivacy.it" target="_blank" rel="noopener noreferrer">www.garanteprivacy.it</a>).
    </p>

    <h2>8. Età minima</h2>
    <p>Per creare un account devi avere almeno 14 anni.</p>

    <h2>9. Modifiche</h2>
    <p>
      Se questa informativa cambia, la nuova versione viene pubblicata su questa pagina con la data
      di aggiornamento.
    </p>
  </>
);

const Terms = () => (
  <>
    <p>
      Questi termini regolano l'uso di UbuntuHub. Usando il sito o creando un account li accetti.
    </p>

    <h2>1. Il servizio</h2>
    <p>
      UbuntuHub è un catalogo gratuito delle attività della diaspora africana in Italia, gestito da{' '}
      <V value={LEGAL.controllerName} />. Consultare il catalogo non richiede un account; l'account
      serve per recensire, salvare i preferiti e pubblicare un'attività. Pubblicare è gratuito e{' '}
      <strong>nessuna posizione si compra</strong>: l'ordine dei risultati dipende solo dalle
      valutazioni degli utenti.
    </p>

    <h2>2. Il tuo account</h2>
    <ul>
      <li>Devi avere almeno 14 anni e fornire dati veritieri.</li>
      <li>Sei responsabile della riservatezza della tua password e di ciò che avviene con il tuo account.</li>
    </ul>

    <h2>3. Pubblicare un'attività</h2>
    <ul>
      <li>Puoi pubblicare solo attività reali, con informazioni corrette e aggiornate.</li>
      <li>Chi pubblica una scheda è responsabile del suo contenuto e delle immagini caricate, di cui deve avere i diritti.</li>
      <li>
        Una scheda è visibile subito. Il badge <strong>«Verificata»</strong> viene assegnato solo
        dopo un controllo del nostro team: indica che la scheda è stata verificata, non è una
        garanzia sulla qualità dei prodotti o dei servizi dell'attività.
      </li>
    </ul>

    <h2>4. Recensioni</h2>
    <ul>
      <li>Ogni recensione deve raccontare un'esperienza reale. È ammessa una recensione per persona e per attività.</li>
      <li>
        Sono vietati contenuti offensivi, discriminatori, falsi o pubblicitari, e la pubblicazione
        di dati personali di altre persone.
      </li>
      <li>
        Puoi modificare o eliminare le tue recensioni in ogni momento. Gli amministratori possono
        rimuovere una recensione non conforme, ma non possono modificarne il testo.
      </li>
    </ul>

    <h2>5. Moderazione</h2>
    <p>
      I contenuti vengono controllati dopo la pubblicazione. Per segnalare una scheda o una
      recensione scorretta scrivi a <Email />. Possiamo rimuovere i contenuti che violano questi
      termini e sospendere gli account che li violano ripetutamente.
    </p>

    <h2>6. I tuoi contenuti</h2>
    <p>
      Resti titolare dei contenuti che pubblichi. Ci concedi una licenza gratuita e non esclusiva
      per mostrarli su UbuntuHub finché restano pubblicati. Quando li elimini, smettiamo di mostrarli.
    </p>

    <h2>7. Responsabilità</h2>
    <p>
      Le informazioni sulle attività sono fornite dagli utenti: facciamo il possibile per
      mantenerle corrette, ma non possiamo garantirne l'esattezza. Il servizio è offerto così
      com'è e può essere modificato o interrotto. Nei limiti consentiti dalla legge, non siamo
      responsabili dei rapporti tra utenti e attività.
    </p>

    <h2>8. Modifiche ai termini</h2>
    <p>Se questi termini cambiano, la nuova versione viene pubblicata su questa pagina con la data di aggiornamento.</p>

    <h2>9. Legge applicabile</h2>
    <p>
      Questi termini sono regolati dalla legge italiana. Se sei un consumatore, restano salvi i
      diritti e il foro che la legge ti riconosce.
    </p>

    <h2>10. Contatti</h2>
    <p><Email /></p>
  </>
);

const LegalPage = ({ kind }) => {
  const { language } = useLanguage();
  const t = (path) => getTranslation(path, language);
  const isPrivacy = kind === 'privacy';
  const title = isPrivacy ? t('legal.privacyTitle') : t('legal.termsTitle');

  // Not indexed by search engines until every field is filled in
  usePageMeta({ title, noIndex: !legalIsComplete() });

  return (
    <article className="legal">
      <h1>{title}</h1>
      <p className="legal-updated">Ultimo aggiornamento: {LEGAL.lastUpdated}</p>
      {language !== 'it' && <p className="legal-note">{t('legal.italianOnly')}</p>}

      {isPrivacy ? <Privacy /> : <Terms />}

      <p className="legal-back">
        <Link to={isPrivacy ? '/termini' : '/privacy'}>
          {isPrivacy ? t('legal.termsTitle') : t('legal.privacyTitle')}
        </Link>
        {' · '}
        <Link to="/">{t('legal.back')}</Link>
      </p>
    </article>
  );
};

export default LegalPage;

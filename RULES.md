# RULES.md — Regolamento Ufficiale Pescecane Grand Prix & Circuito Commander / Limited

> **Nota di funzionamento dinamico**: Questo documento rappresenta il **regolamento di riferimento e seed iniziale** della piattaforma. Tutte le soglie numeriche, le house rules, la policy proxy e le liste carte (Banlist WotC, Game Changers, Ban/Unban Pescecane) risiedono su Cloud Firestore e sono aggiornabili in tempo reale dal **Backoffice**, con data di ultimo aggiornamento sempre visibile in app.

---

## 1. Struttura del Pescecane Grand Prix

1. **Iscrizione & Dichiarazione Mazzo**:
   - L'iscrizione avviene in app in 1 tap dichiarando esclusivamente il proprio **Comandante** (ed eventuale Partner, Background o Companion).
   - **Nessun caricamento delle 99 carte**: il sistema non richiede l'invio della decklist completa per garantire massima velocità e zero burocrazia.
   - Qualora l'evento raggiunga la capienza massima, i nuovi iscritti entrano automaticamente in **lista d'attesa** in ordine cronologico.
2. **Check-in & Gestione Economica**:
   - **L'app non gestisce né traccia alcun pagamento o quota** (nessun importo, acconto o metodo di pagamento).
   - Ogni eventuale contributo per affitto sala, buste Draft o premi è gestito esclusivamente **dal vivo al banco check-in** il giorno dell'evento.
   - Al proprio arrivo, il giocatore viene spuntato dal Master come **"Check-in presente"**: solo i giocatori con check-in confermato vengono inseriti nei pod del Turno 1.
3. **Turni di Qualificazione Commander**:
   - Il numero di turni di Svizzera Commander scala in base ai giocatori presenti al check-in:
     - **Fino a 16 giocatori**: **3 turni**
     - **Oltre 16 giocatori**: **4 turni**
     - *(Il Master può regolare il numero di turni dal Backoffice prima dell'avvio del Turno 1).*
   - Dal Turno 2 in poi i pod sono composti in **Svizzera per fascia di punteggio**, minimizzando il più possibile gli scontri ripetuti contro gli stessi avversari.
4. **Composizione Tavoli (Pod da 4 e da 3)**:
   - I tavoli standard sono da **4 giocatori**.
   - Se il numero dei presenti non è divisibile per 4, gli ultimi tavoli della fascia punti più bassa vengono composti da **3 giocatori** (al massimo 3 pod da 3 giocatori).
   - **Mai pod da 5 giocatori e nessun Bye** nei tornei Commander. I pod da 3 assegnano esattamente gli stessi punti dei pod da 4.
5. **Ordine di Partenza al Tavolo**:
   - L'app assegna il numero del tavolo e i componenti del pod; l'ordine di partenza viene deciso dal vivo tirando il **dado** al tavolo.
6. **Cut Top 8 Draft (Attivabile / Disattivabile per Evento)**:
   - Sul **Pescecane Grand Prix** al termine della Svizzera Commander i primi 8 accedono alla **Top 8 Draft** (Booster Draft o Chaos Draft).
   - Sui tornei **Weekly Commander** nei negozi, la Top 8 Draft è **disattivata di default** (il torneo si chiude al termine dei turni di Svizzera Commander).

---

## 2. Punteggi, Timer e Tie-Breaker

*(Valori di default; interamente configurabili dalla Dev Console / Backoffice per evento o stagione).*

### 2.1 Punteggio Tavolo Commander
- **Vittoria**: **5 punti**
- **Pareggio**: **1 punto** assegnato a tutti i giocatori del tavolo
- **Sconfitta**: **0 punti**
- **Valorizzazione Partecipazione (Campionato)**: ogni tavolo giocato fino a conclusione regolare (anche in caso di sconfitta) viene registrato e valorizzato nel calcolo dei punti presenza del Campionato Annuale.

### 2.2 Timer Turno Commander
- **Durata standard**: **75 minuti**.
- **Procedura allo scadere del tempo (`00:00`)**: **finisce esclusivamente il turno del giocatore attivo** in quel preciso momento. Se al termine di quel turno nessun giocatore ha vinto la partita, l'incontro termina immediatamente in **Pareggio** (1 punto a tutto il tavolo).

### 2.3 Criteri di Spareggio (Tie-Breaker)
A parità di punti in classifica al termine dei turni di Svizzera Commander:
1. **OMW% (Opponent Match Win %)**: forza media degli avversari affrontati nei turni precedenti, con **floor minimo del 25%** per singolo avversario.
2. **Numero di vittorie secche** ottenute ai tavoli.
3. **Spareggio / Override arbitrato dal Master** in caso di ulteriore parità residua sul filo dell'ingresso in Top 8.

---

## 3. Condotta al Tavolo & Fair Play

1. **Divieto di Patte Intenzionali (No ID)**: non è consentito concordare patte intenzionali al tavolo per assicurarsi la classifica. Le partite si giocano regolarmente fino a una vittoria o alla scadenza del timer.
2. **Concessione (Scoop) a Velocità Stregoneria**: un giocatore può concedere la partita **esclusivamente durante il proprio turno a pila vuota (velocità stregoneria)**, così da impedire *spite scoop* che neghino trigger di combattimento, pescate o risorse agli altri giocatori. Fanno eccezione solo reali emergenze personali esterne al gioco, da segnalare al Master.
3. **Clausola Anti-Kingmaking**: ogni giocatore è tenuto a giocare per massimizzare le proprie possibilità di vittoria o sopravvivenza. Azioni deliberate volte unicamente a consegnare la vittoria a un terzo giocatore senza alcun vantaggio proprio sono vietate e sanzionabili dal Master.
4. **Drop (Ritiro dal Torneo)**: un giocatore che decide di lasciare l'evento deve comunicarlo al banco Master o segnalarlo in app prima dell'abbinamento del turno successivo.

---

## 4. Top 8 Draft & Sezione Limited Standalone

### 4.1 Fase Finale Top 8 Draft (Grand Prix)
1. **Proprietà delle Carte**: **ciascun giocatore tiene le carte che drafta** (nessun *rare redraft* a fine torneo).
2. **Formato**: **Booster Draft** oppure **Chaos Draft**, secondo impostazione dell'evento.
3. **Seating & Deckbuilding**: estrazione casuale degli 8 posti al tavolo (`Seat 1` – `Seat 8`) gestita dall'app, seguita da timer dedicato a pick e costruzione mazzo (minimo **40 carte**, terre base fornite dall'organizzazione).
4. **Eliminazione Diretta 1v1 Best-of-3 (Incrocio Ufficiale al Tavolo)**:
   Per evitare che i giocatori affrontino subito i vicini di passaggio delle buste, i Quarti di Finale incrociano i lati opposti del tavolo:
   - **Quarti Lato A**: `Seat 1 vs Seat 5` · `Seat 3 vs Seat 7` → Semifinale 1
   - **Quarti Lato B**: `Seat 2 vs Seat 6` · `Seat 4 vs Seat 8` → Semifinale 2
   - **Finale**: Vincitore Semifinale 1 vs Vincitore Semifinale 2
5. **Scelta Play/Draw**: in tutti i turni della Top 8, il giocatore con il **piazzamento migliore nella classifica Svizzera Commander** sceglie se iniziare per primo o pescare in Gara 1.

### 4.2 Tornei Limited Standalone (Sezione Limited)
- Gestisce eventi **Booster Draft** o **Chaos Draft** indipendenti (disattivabile globalmente da Backoffice se non usata).
- Include seating casuale al tavolo e timer Draft/Deckbuilding.
- Formula selezionabile per singolo evento:
  - **3 turni di Svizzera 1v1 Best-of-3**: timer **50 minuti** + 5 turni addizionali, punteggio **3 pt vittoria / 1 pt pareggio / 0 pt sconfitta**, tie-breaker ufficiali `OMW%` (floor 33%), `GW%`, `OGW%`.
  - **Eliminazione Diretta 1v1 Best-of-3** con accoppiamento incrociato sul tavolo.

---

## 5. Deckbuilding — Bracket 2 "Pescecane" & House Rules

1. **Regole Base Commander**:
   - Mazzo da **100 carte** esatte (Comandante/i inclusi), formato **Singleton** (max 1 copia per carta eccetto terre base o carte che lo permettono espressamente), stretta osservanza dell'**Identità di Colore** del Comandante.
   - **40 punti vita iniziali**, sconfitta a **21 danni da combattimento** dallo stesso Comandante o **10 segnalini Veleno**.
   - **London Mulligan** con il **primo mulligan gratuito** in ogni partita.
2. **Bracket 2 Puro — ZERO Game Changers**:
   - È vietato includere **qualsiasi carta presente nella lista Game Changers** (vedi Sezione 6.2), sia come Comandante sia tra le 99 carte.
3. **Combo Infinite & Sinergie**:
   - **Vietate tutte le combo infinite a 2 carte** (incluse varianti con il Comandante come uno dei 2 pezzi).
   - Combo o sinergie chiuditrici di partita a **3 o più carte** sono ammesse esclusivamente **dal Turno 7 in poi**.
4. **Turni Extra**:
   - **Vietato concatenare, copiare o riciclare turni extra** all'interno della stessa partita.
5. **Mass Land Denial (MLD) & Hard-Lock Stax**:
   - **Vietato qualsiasi effetto di Mass Land Denial**: distruzione massiva di terre (*Armageddon*, *Ravages of War*, *Ruination*, *Jokulhaups*), blocco o alterazione punitiva di tutte le terre (*Blood Moon*, *Magus of the Moon*, *Back to Basics*, *Winter Moon*), e blocchi duri sulle risorse/stappo (*Winter Orb*, *Static Orb*, *Stasis*, *Hokori, Dust Drinker*, *Rising Waters*, ecc.).
6. **Zero Tutori Generici Non-Terra**:
   - **Vietato qualsiasi tutore non-terra generico** (es. *Diabolic Tutor*, *Mastermind's Acquisition*, *Idyllic Tutor*, *Solve the Equation*, *Fabricate*, *Chord of Calling*, *Green Sun's Zenith*, *Eladamri's Call*, ecc.).
   - Gli effetti di **ramp che cercano terre** (es. *Cultivate*, *Kodama's Reach*, *Farseek*, *Rampant Growth*, fetchland) sono **regolarmente ammessi**.
7. **Policy Proxy (Pescecane Grand Prix)**:
   - Per il Pescecane Grand Prix le **proxy sono libere**, a condizione tassativa che si tratti di **stampe a colori nitide e pienamente leggibili** (testo, costo di mana e artwork riconoscibili), inserite in bustine opache con **spessore e rigidità indistinguibili dalle carte originali**.
   - **Vietati** foglietti scritti a penna, carte capovolte con nome scarabocchiato o proxy che rendano il mazzo riconoscibile al tatto.
   - Per i tornei **Weekly** presso negozi ufficiali WPN o eventi dedicati, l'organizzatore può impostare dal Backoffice `proxyPolicy: 'none_wpn'` (solo carte originali) o `proxyPolicy: 'capped'`.

---

## 6. Banlist Dinamica & Aggiornamento WotC (14 Dicembre 2026)

Il regolamento applica la **Banlist Ufficiale Commander Wizards of the Coast** unita all'esclusione totale dei **Game Changers** (Bracket 2 puro) e a eventuali **Ban/Unban Custom Pescecane**.
In concomitanza con l'annuncio Commander B&R / Brackets di Wizards of the Coast del **14 dicembre 2026**, il Backoffice integra la funzione **"Sync 1-Click Scryfall"** per importare immediatamente ogni aggiunta o rimozione ufficiale evidenziandola con il badge **`NEW`** senza dover toccare il codice dell'app.

### Esclusioni Strutturali di Formato
- Tutte le carte con riferimento al gioco **Ante** (9 carte).
- Tutte le carte di tipo **Conspiracy** (25 carte), **Plane**, **Phenomenon**, **Scheme**, **Vanguard**, **Attraction**, **Contraption**, carte **Stickers** e carte *silver-border / acorn*.
- ***Lutri, the Spellchaser*** è legalmente utilizzabile nelle 99 o come Comandante, ma **non può essere usato come Companion** in Commander (regola intrinseca Companion: limite 100 carte).

### 6.1 Seed Iniziale — Banlist Ufficiale Commander WotC (49 Carte)
*(Stato base pre-caricato da Scryfall al 14/12/2026 — aggiornabile 1-click dal Backoffice)*

1. `Ancestral Recall`
2. `Balance`
3. `Black Lotus`
4. `Channel`
5. `Chaos Orb`
6. `Cleanse`
7. `Crusade`
8. `Dockside Extortionist`
9. `Emrakul, the Aeons Torn`
10. `Erayo, Soratami Ascendant // Erayo's Essence`
11. `Falling Star`
12. `Fastbond`
13. `Flash`
14. `Golos, Tireless Pilgrim`
15. `Griselbrand`
16. `Hullbreacher`
17. `Imprison`
18. `Invoke Prejudice`
19. `Iona, Shield of Emeria`
20. `Jeweled Lotus`
21. `Jihad`
22. `Karakas`
23. `Leovold, Emissary of Trest`
24. `Library of Alexandria`
25. `Limited Resources`
26. `Mana Crypt`
27. `Mox Emerald`
28. `Mox Jet`
29. `Mox Pearl`
30. `Mox Ruby`
31. `Mox Sapphire`
32. `Nadu, Winged Wisdom`
33. `Paradox Engine`
34. `Pradesh Gypsies`
35. `Primeval Titan`
36. `Prophet of Kruphix`
37. `Recurring Nightmare`
38. `Rofellos, Llanowar Emissary`
39. `Shahrazad`
40. `Stone-Throwing Devils`
41. `Sundering Titan`
42. `Sylvan Primordial`
43. `Time Vault`
44. `Time Walk`
45. `Tinker`
46. `Tolarian Academy`
47. `Trade Secrets`
48. `Upheaval`
49. `Yawgmoth's Bargain`

### 6.2 Seed Iniziale — Lista Game Changers (53 Carte — Escluse in Bracket 2)
*(Non ammesse nel Pescecane Grand Prix Bracket 2 — sincronizzabili 1-click da Scryfall)*

1. `Ad Nauseam`
2. `Ancient Tomb`
3. `Aura Shards`
4. `Biorhythm`
5. `Bolas's Citadel`
6. `Braids, Cabal Minion`
7. `Chrome Mox`
8. `Coalition Victory`
9. `Consecrated Sphinx`
10. `Crop Rotation`
11. `Cyclonic Rift`
12. `Demonic Tutor`
13. `Drannith Magistrate`
14. `Enlightened Tutor`
15. `Farewell`
16. `Field of the Dead`
17. `Fierce Guardianship`
18. `Force of Will`
19. `Gaea's Cradle`
20. `Gamble`
21. `Gifts Ungiven`
22. `Glacial Chasm`
23. `Grand Arbiter Augustin IV`
24. `Grim Monolith`
25. `Humility`
26. `Imperial Seal`
27. `Intuition`
28. `Jeska's Will`
29. `Lion's Eye Diamond`
30. `Mana Vault`
31. `Mishra's Workshop`
32. `Mox Diamond`
33. `Mystical Tutor`
34. `Narset, Parter of Veils`
35. `Natural Order`
36. `Necropotence`
37. `Notion Thief`
38. `Opposition Agent`
39. `Orcish Bowmasters`
40. `Panoptic Mirror`
41. `Rhystic Study`
42. `Seedborn Muse`
43. `Serra's Sanctum`
44. `Smothering Tithe`
45. `Survival of the Fittest`
46. `Teferi's Protection`
47. `Tergrid, God of Fright // Tergrid's Lantern`
48. `Thassa's Oracle`
49. `The One Ring`
50. `The Tabernacle at Pendrell Vale`
51. `Underworld Breach`
52. `Vampiric Tutor`
53. `Worldly Tutor`

### 6.3 Ban / Unban Custom Pescecane (Gestiti da Backoffice)

| Carta | Tipo Override | Nota / Motivazione | Data Modifica |
| :--- | :--- | :--- | :--- |
| *(Nessun override attivo nel seed iniziale)* | — | Le integrazioni o eccezioni locali vengono inserite live da `supermaster_dev` / Global Master su Firestore. | — |

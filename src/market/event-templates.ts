import {MarketEventEffect} from "../models/market-event-code";

export enum EventKind {
    EARNINGS = 'EARNINGS',   // zmienia zysk firmy - kurs przesuwa się na stałe
    SENTIMENT = 'SENTIMENT', // tylko emocje/plotki - fundamenty bez zmian, kurs z czasem wraca
    DIVIDEND = 'DIVIDEND',   // podwyżka/obcięcie dywidendy
    PAYOUT = 'PAYOUT',       // dzień wypłaty dywidend (informacyjny)
}

// Szablon wydarzenia giełdowego. min/max to bazowa siła ruchu kursu (ułamek ceny),
// mnożona potem przez wrażliwość typu spółki. Znak nadaje efekt.
export interface EventTemplate {
    message: string;
    effect: MarketEventEffect;
    kind: EventKind;
    min: number;
    max: number;
}

const P = MarketEventEffect.POSITIVE;
const N = MarketEventEffect.NEGATIVE;
const Z = MarketEventEffect.NEUTRAL;

// wyniki / zyski
const pos = (message: string, min = 0.02, max = 0.05): EventTemplate => ({message, effect: P, kind: EventKind.EARNINGS, min, max});
const neg = (message: string, min = 0.02, max = 0.05): EventTemplate => ({message, effect: N, kind: EventKind.EARNINGS, min, max});
// emocje - kurs skacze, ale zysk się nie zmienia
const hype = (message: string, min = 0.03, max = 0.06): EventTemplate => ({message, effect: P, kind: EventKind.SENTIMENT, min, max});
const panic = (message: string, min = 0.03, max = 0.06): EventTemplate => ({message, effect: N, kind: EventKind.SENTIMENT, min, max});
const neu = (message: string): EventTemplate => ({message, effect: Z, kind: EventKind.SENTIMENT, min: 0, max: 0.006});
// dywidendy
const divUp = (message: string): EventTemplate => ({message, effect: P, kind: EventKind.DIVIDEND, min: 0.01, max: 0.025});
const divCut = (message: string): EventTemplate => ({message, effect: N, kind: EventKind.DIVIDEND, min: 0.02, max: 0.04});

export const companyEventTemplates: Record<string, EventTemplate[]> = {
    ALG: [
        pos('AlgCompany odkryła przełomową metodę fotosyntezy! Zyski rosną szybciej niż algi.', 0.04, 0.07),
        pos('Zwiększono liczbę dziupli mieszkalnych na rafie. Każda potrzebuje firanek z alg.'),
        hype('WIELORYB-INWESTOR wpłynął i kupił 30% akcji ALG. Kazał wszystkim śpiewać.'),
        neg('Plankton Corp. wypuścił darmowe algi. Mikroskopijne, ale darmowe. Marże AlgCompany spadają.'),
        neg('Rekin-CEO odszedł bez podania przyczyny. Podobno zjadł CFO podczas lunchu.', 0.04, 0.07),
        panic('SKANDAL! Wyciekły dokumenty pokazujące, że algi są... zielone! Szok!'),
        neu('Krab przejął dział HR AlgCompany. Wszyscy chodzą bokiem, ale wyniki bez zmian.'),
    ],
    DELF: [
        pos('Serial "Gra o Rafę" na Delfin Media bije rekordy. Subskrypcje +40%!', 0.04, 0.07),
        pos('Delfin Media podnosi abonament. Nikt nie rezygnuje, bo jest serial o fokach.'),
        neg('Finał "Gry o Rafę" okazał się fatalny. Masowe rezygnacje z abonamentu.', 0.04, 0.07),
        neg('Delfiny strajkują: nie będą więcej skakać przez obręcz za śledzia.'),
        hype('Delfin Media trenduje na Rybim TikToku. Nikt nie wie dlaczego.'),
        neu('Delfin Media dodaje przycisk "pomiń intro". Przyjęto chłodno.'),
    ],
    ORKA: [
        pos('Orka Tech pokazała sonar 5G. Sprzedaż w pierwszy dzień przebiła plany.'),
        pos('Orka Tech wchodzi w AI: Artificial Ichtiologia. Pierwsze kontrakty podpisane.'),
        neg('Wyciek danych! Sonar Orki nagrywał rozmowy w ławicach bez zgody. Kary na horyzoncie.'),
        neg('Orka Tech przegrała proces patentowy z Delfin Media o klikanie.'),
        divUp('Orka Tech podnosi dywidendę o 20%. "Mamy więcej muszelek niż pomysłów".'),
        neu('Orka Tech zmieniła nazwę na "O". Nic więcej się nie zmieniło.'),
    ],
    REKN: [
        pos('Rekin Capital przejął mniejszy bank. Dosłownie go połknął. Zyski w górę.'),
        pos('Stopy procentowe w górę - Rekin Capital zarabia więcej na kredytach.'),
        neg('Rekin Capital udzielił kredytu sardynkom. Sardynki uciekły w ławicy.'),
        panic('Nadzór finansowy sprawdza, czemu klienci banku znikają po wizycie w oddziale.'),
        divUp('Rekin Capital wypłaci rekordową dywidendę. Zęby błyszczą.'),
        neu('Prezes Rekin Capital ogłasza, że jest wegetarianinem. Nikt nie wierzy.'),
    ],
    ZOLW: [
        pos('Żółw Express otworzył nową trasę. Zajęło to tylko 12 lat.'),
        neg('Żółw Express spóźnił się z dostawą o 40 lat. Klient zmarł ze starości.'),
        neg('Konkurencja: Węgorz Ekspres dowozi 10x szybciej. I razi prądem.'),
        divUp('Żółw Express podnosi dywidendę! Jak co roku od czasów dinozaurów.'),
        divCut('Żółw Express obcina dywidendę, bo musi kupić nowe skorupy dla floty.'),
        neu('Prezes Żółw Express obchodzi 180. urodziny. Tort jeszcze się piecze.'),
    ],
    KRAB: [
        pos('Krabby Logistics dostarczył paczkę na czas! Pierwszy raz w historii. Analitycy płaczą.'),
        pos('Krabby podpisał kontrakt z Orką na dostawę 10 mln sonarów.'),
        neg('Kurier Krabby poszedł bokiem i trafił do Rowu Mariańskiego z 300 paczkami.'),
        neg('Strajk szczypiec! Kraby żądają skarpetek na wszystkie 10 nóg.'),
        divCut('Krabby Logistics zawiesza dywidendę - trzeba kupić nowe wózki.'),
        neu('Krabby zmienia logo z czerwonego na trochę bardziej czerwone.'),
    ],
    OSTR: [
        pos('Ostryga Luxury wypuściła perłę wielkości arbuza. Kolejka do sklepu do Islandii.', 0.03, 0.06),
        hype('Celebryta-delfin pokazał się z naszyjnikiem Ostrygi na gali.'),
        neg('Ryby oszczędzają! Zamiast pereł kupują żwirek z akwarium.'),
        neg('Podróbki pereł z plastiku zalewają ocean. Dosłownie zalewają.'),
        neu('Ostryga Luxury zamknęła się w sobie na kwartał. Bez komentarza.'),
    ],
    HOMR: [
        pos('Homar Motors: rekordowe zamówienia na skuter "Szczypiec 3000".', 0.03, 0.06),
        pos('Rząd Głębin dopłaca do skuterów elektrycznych. Homar zaciera szczypce.'),
        neg('Akcja serwisowa! W skuterach Homara odpadają szczypce przy skręcie w lewo.'),
        neg('Brakuje muszli do produkcji karoserii. Fabryka Homara stoi.'),
        neu('Homar Motors pokazał skuter w kolorze "ugotowany". Mieszane reakcje.'),
    ],
    MEDZ: [
        pos('Meduza Energy pierwszy raz od lat wychodzi na plus! Nowa turbina parzydełkowa działa.', 0.05, 0.09),
        pos('Rząd Głębin podpisał z Meduzą wieloletni kontrakt na prąd.'),
        neg('Awaria! Meduzy poparzyły inspektora BHP. Elektrownia zamknięta do odwołania.', 0.05, 0.09),
        neg('Meduzy odpłynęły z prądem morskim. Razem z połową zarządu.'),
        hype('Plotka: Orka Tech chce przejąć Meduzę Energy. Nikt nic nie potwierdza.'),
        neu('Meduza Energy testuje nowy kolor świecenia: fioletowy. Klienci obojętni.'),
    ],
    KLMR: [
        pos('Kałamarnica Ink drukuje oficjalne gazety rafy. Atrament za darmo, bo własny.', 0.05, 0.09),
        pos('Nowy pomysł: tatuaże atramentem kałamarnicy. Zamówienia zalewają firmę.'),
        neg('Kałamarnica się wystraszyła na konferencji i zaplamiła raport roczny. Strata większa.', 0.05, 0.09),
        neg('Ryby przechodzą na e-booki. Papier mięknie w wodzie, kto by pomyślał.'),
        panic('Ktoś na forum napisał, że Kałamarnica zbankrutuje. Bez żadnych dowodów.'),
        neu('Kałamarnica Ink drukuje teraz w kolorze. Kolor: czarny.'),
    ],
    KORL: [
        pos('Wycena gruntów Koral Estate okazała się 2x wyższa niż w księgach!', 0.04, 0.07),
        pos('Koral Estate dostał pozwolenie na osiedle "Nowa Rafa". Widok na głębię w cenie.'),
        neg('Ocieplenie wody! Koralowce bledną, a z nimi wycena gruntów.'),
        neg('Wspólnota rybek zaskarżyła Koral Estate za zbyt ciasne szczeliny.'),
        divUp('Koral Estate dzieli się czynszami - wyższa dywidenda!'),
        neu('Koral Estate urósł o 2 cm. Zgodnie z planem.'),
    ],
    WRAK: [
        pos('Nurkowie znaleźli złoto we wraku "Szczęśliwa Flądra"! Skarby Wraku na fali.', 0.05, 0.09),
        pos('Skarby Wraku sprzedały jeden statek muzeum za fortunę.'),
        neg('W ładowni wraku "Królowa Mórz" były tylko stare kalosze.'),
        neg('Spór sądowy: pirat-emeryt twierdzi, że połowa wraków jest jego.'),
        hype('Plotka: mapa skarbów w biurze prezesa! Prezes: "To menu z pizzerii".'),
        neu('Skarby Wraku malują ogrodzenie wokół wraków. Na niebiesko.'),
    ],
};

// Szablony pasujące do dowolnej spółki. {name} zostanie podmienione.
export const genericEventTemplates: EventTemplate[] = [
    pos('{name} pobiła prognozy wyników! Krewetki z Wall Street zachwycone.'),
    neg('{name} rozczarowała wynikami kwartalnymi. Analitycy chowają się w ukwiałach.'),
    neg('Kontrola skarbówki w {name}. Urzędnik-węgorz znalazł zaległe podatki.'),
    hype('Influencer-rozdymka poleca {name}. Nadęło się zainteresowanie.'),
    panic('Prezes {name} przyłapany na sprzedaży swoich akcji. Ups.'),
    neu('{name} organizuje dzień otwarty. Przyszły trzy płotki i ślimak.'),
    neu('Plotka: {name} rozważa przeprowadzkę na inną rafę. Na razie bez decyzji.'),
];

// Szablony dywidendowe dla spółek, które płacą dywidendę
export const genericDividendTemplates: EventTemplate[] = [
    divUp('{name} podnosi dywidendę! Akcjonariusze dostaną więcej muszelek.'),
    divCut('{name} obcina dywidendę. Muszelki zostają w firmie na "inwestycje".'),
];

// Eventy globalne - zmieniają zyski całej rafy. Najmocniej czują je spółki cykliczne.
export const globalEventTemplates: EventTemplate[] = [
    {message: 'HOSSA NA RAFIE! Bank Centralny Głębin obniża stopy. Ryby wydają muszelki garściami.', effect: P, kind: EventKind.EARNINGS, min: 0.01, max: 0.02},
    {message: 'Ciepły prąd morski przyniósł turystów i obfitość planktonu. Konsumpcja rośnie!', effect: P, kind: EventKind.EARNINGS, min: 0.01, max: 0.02},
    {message: 'Sztorm na powierzchni! Statki rybackie krążą nad rafą. Gospodarka hamuje.', effect: N, kind: EventKind.EARNINGS, min: 0.01, max: 0.02},
    {message: 'Inflacja planktonu! Bank Centralny Głębin podnosi stopy procentowe.', effect: N, kind: EventKind.EARNINGS, min: 0.01, max: 0.02},
    {message: 'KRACH? Taksówkarz-flądra przegląda swoje portfolio. To nigdy nie wróży dobrze.', effect: N, kind: EventKind.SENTIMENT, min: 0.01, max: 0.02},
    {message: 'Raport Banku Centralnego Głębin: "Woda jest mokra". Rynek bez reakcji.', effect: Z, kind: EventKind.SENTIMENT, min: 0, max: 0.003},
];

export const PAYOUT_MESSAGE = 'Dzień wypłaty dywidend! Spółki dywidendowe przelały akcjonariuszom muszelki 💰';

// Dla typów bez własnych dywidend nie losujemy eventów dywidendowych
export const paysDividends = (dividendPerShare: number) => dividendPerShare > 0;

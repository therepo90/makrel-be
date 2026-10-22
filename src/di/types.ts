// Identyfikatory zależności, które nie są klasami (konfiguracja, połączenie z bazą).
// Klasy serwisów rejestrujemy i wstrzykujemy bezpośrednio po klasie.
export const TYPES = {
    Config: Symbol.for('Config'),
    DataSource: Symbol.for('DataSource'),
};

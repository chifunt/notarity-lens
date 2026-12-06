/**
 * Country gazetteer for the document reader.
 *
 * Each entry lists the ways a country shows up in legal paperwork: its own
 * name (English plus the native, German and Spanish spellings that appear in
 * bilingual deeds), demonyms ("Spanish tax authorities") and the cities that
 * are named instead of the country ("the corporate seat is in Vienna").
 */
export type CountryEntry = {
  code: string;
  name: string;
  aliases: string[];
  demonyms: string[];
  cities: string[];
};

type Row = [code: string, name: string, aliases: string, demonyms: string, cities: string];

const ROWS: Row[] = [
  ["AT", "Austria", "Österreich|Republic of Austria", "Austrian|österreichisch\\p{L}*", "Vienna|Wien|Graz|Linz|Salzburg|Innsbruck"],
  ["AU", "Australia", "Commonwealth of Australia", "Australian", "Sydney|Melbourne|Brisbane|Perth|Canberra"],
  ["BE", "Belgium", "Belgien|Bélgica|Belgique", "Belgian", "Brussels|Antwerp|Ghent"],
  ["BG", "Bulgaria", "Bulgarien", "Bulgarian", "Sofia|Plovdiv"],
  ["BR", "Brazil", "Brasil|Brasilien", "Brazilian", "São Paulo|Rio de Janeiro|Brasília"],
  ["CA", "Canada", "Kanada|Canadá", "Canadian", "Toronto|Vancouver|Montreal|Montréal|Ottawa|Calgary"],
  ["CH", "Switzerland", "Schweiz|Suiza|Swiss Confederation", "Swiss", "Zurich|Zürich|Geneva|Basel|Bern|Lausanne|Zug"],
  ["CN", "China", "People's Republic of China", "Chinese", "Beijing|Shanghai|Shenzhen|Guangzhou"],
  ["CY", "Cyprus", "Zypern", "Cypriot", "Nicosia|Limassol"],
  ["CZ", "Czech Republic", "Czechia|Tschechien", "Czech", "Prague|Brno"],
  ["DE", "Germany", "Deutschland|Alemania|Federal Republic of Germany", "German|deutsch\\p{L}*", "Berlin|Munich|München|Hamburg|Frankfurt|Cologne|Köln|Stuttgart|Düsseldorf"],
  ["DK", "Denmark", "Dänemark|Dinamarca", "Danish", "Copenhagen|Aarhus"],
  ["EE", "Estonia", "Estland", "Estonian", "Tallinn|Tartu"],
  ["ES", "Spain", "España|Spanien|Kingdom of Spain", "Spanish|español\\p{L}*", "Madrid|Barcelona|Valencia|Seville|Sevilla|Málaga|Malaga|Bilbao|Alicante|Palma"],
  ["FI", "Finland", "Finnland", "Finnish", "Helsinki|Espoo|Tampere"],
  ["FR", "France", "Frankreich|Francia", "French", "Paris|Lyon|Marseille|Toulouse"],
  ["GB", "United Kingdom", "UK|U\\.K\\.|Great Britain|England|Scotland|Wales|Vereinigtes Königreich|Reino Unido", "British", "London|Manchester|Birmingham|Edinburgh|Glasgow|Bristol|Leeds"],
  ["GR", "Greece", "Griechenland|Grecia", "Greek", "Athens|Thessaloniki"],
  ["HR", "Croatia", "Kroatien", "Croatian", "Zagreb"],
  ["HU", "Hungary", "Ungarn", "Hungarian", "Budapest"],
  ["IE", "Ireland", "Irland|Republic of Ireland", "Irish", "Dublin|Galway"],
  ["IL", "Israel", "", "Israeli", "Tel Aviv|Jerusalem|Haifa"],
  ["IN", "India", "Indien", "Indian", "Mumbai|Delhi|New Delhi|Bengaluru|Bangalore|Chennai|Hyderabad"],
  ["IT", "Italy", "Italia|Italien", "Italian", "Rome|Roma|Milan|Milano|Turin|Naples|Florence|Bologna"],
  ["JP", "Japan", "Japón", "Japanese", "Tokyo|Osaka|Kyoto|Yokohama"],
  ["LT", "Lithuania", "Litauen|Lietuva|Republic of Lithuania", "Lithuanian", "Vilnius|Kaunas|Klaipėda|Klaipeda"],
  ["LU", "Luxembourg", "Luxemburg", "Luxembourgish", ""],
  ["LV", "Latvia", "Lettland", "Latvian", "Riga"],
  ["MT", "Malta", "", "Maltese", "Valletta"],
  ["MX", "Mexico", "México|Mexiko", "Mexican", "Mexico City|Guadalajara|Monterrey"],
  ["NG", "Nigeria", "", "Nigerian", "Lagos|Abuja"],
  ["NL", "Netherlands", "The Netherlands|Niederlande|Países Bajos|Holland", "Dutch", "Amsterdam|Rotterdam|The Hague|Utrecht|Eindhoven"],
  ["NO", "Norway", "Norwegen|Noruega", "Norwegian", "Oslo|Bergen"],
  ["NZ", "New Zealand", "Neuseeland", "", "Auckland|Wellington"],
  ["PL", "Poland", "Polen|Polonia", "Polish", "Warsaw|Kraków|Krakow|Wrocław|Gdańsk"],
  ["PT", "Portugal", "", "Portuguese", "Lisbon|Lisboa|Porto"],
  ["RO", "Romania", "Rumänien", "Romanian", "Bucharest|Cluj-Napoca"],
  ["SE", "Sweden", "Schweden|Suecia", "Swedish", "Stockholm|Gothenburg|Malmö"],
  ["SG", "Singapore", "Singapur", "Singaporean", ""],
  ["SI", "Slovenia", "Slowenien", "Slovenian", "Ljubljana"],
  ["SK", "Slovakia", "Slowakei", "Slovak", "Bratislava"],
  ["TR", "Turkey", "Türkiye|Türkei", "Turkish", "Istanbul|Ankara|Izmir"],
  ["AE", "United Arab Emirates", "UAE|U\\.A\\.E\\.", "Emirati", "Dubai|Abu Dhabi"],
  ["US", "United States", "United States of America|USA|U\\.S\\.A\\.|U\\.S\\.|Estados Unidos|Vereinigte Staaten", "American|estadounidense", "New York|Los Angeles|Chicago|San Francisco|Boston|Seattle|Austin|Miami|Washington"],
  ["ZA", "South Africa", "Südafrika", "South African", "Johannesburg|Cape Town"],
];

function split(value: string) {
  return value ? value.split("|") : [];
}

export const COUNTRIES: CountryEntry[] = ROWS.map(
  ([code, name, aliases, demonyms, cities]) => ({
    code,
    name,
    aliases: split(aliases),
    demonyms: split(demonyms),
    cities: split(cities),
  }),
);

const BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));

function plain(value: string) {
  return value
    .replace(/\\p\{L\}\*/g, "")
    .replace(/\\\./g, ".")
    .trim()
    .toLowerCase();
}

const CODE_BY_LABEL = new Map<string, string>();
for (const country of COUNTRIES) {
  CODE_BY_LABEL.set(country.code.toLowerCase(), country.code);
  for (const label of [country.name, ...country.aliases]) {
    CODE_BY_LABEL.set(plain(label), country.code);
  }
}

/** English name for an ISO code, falling back to the code itself. */
export function countryName(code: string | undefined) {
  if (!code) return "";
  return BY_CODE.get(code.toUpperCase())?.name ?? code.toUpperCase();
}

/**
 * Resolves what a person typed or what a document printed ("Spain", "ES",
 * "España", "U.S.A.") to an ISO 3166-1 alpha-2 code.
 */
export function countryCodeFromText(value: string | undefined) {
  if (!value) return undefined;
  const typed = value.trim().replace(/[,;]+$/, "").toLowerCase();
  const cleaned = typed.replace(/\.+$/, "");
  if (!cleaned) return undefined;
  const direct =
    CODE_BY_LABEL.get(typed) ??
    CODE_BY_LABEL.get(cleaned) ??
    CODE_BY_LABEL.get(cleaned.replace(/^the\s+/, ""));
  if (direct) return direct;
  if (/^[a-z]{2}$/.test(cleaned)) return cleaned.toUpperCase();
  return undefined;
}

export function isKnownCountryCode(code: string | undefined) {
  return Boolean(code && BY_CODE.has(code.toUpperCase()));
}

export type CountryTokenKind = "name" | "demonym" | "city";

export type CountryMatcher = {
  code: string;
  kind: CountryTokenKind;
  pattern: RegExp;
};

const BEFORE = String.raw`(?<![\p{L}\p{N}])`;
const AFTER = String.raw`(?![\p{L}\p{N}])`;

function matcher(code: string, kind: CountryTokenKind, labels: string[]): CountryMatcher[] {
  if (!labels.length) return [];
  // Longest first so "United States of America" wins over "United States".
  const body = [...labels].sort((a, b) => b.length - a.length).join("|");
  return [{ code, kind, pattern: new RegExp(`${BEFORE}(?:${body})${AFTER}`, "gu") }];
}

/**
 * Case-sensitive matchers: "US" the country must not match "us" the pronoun,
 * and "Nice" the city must not match "nice".
 */
export const COUNTRY_MATCHERS: CountryMatcher[] = COUNTRIES.flatMap((country) => [
  ...matcher(country.code, "name", [escapeName(country.name), ...country.aliases]),
  ...matcher(country.code, "demonym", country.demonyms),
  ...matcher(country.code, "city", country.cities),
]);

function escapeName(name: string) {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

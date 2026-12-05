// A small bundled atlas for the search box's instant answers ("where is Peru", "capital of
// Japan", "time in Kenya"). Facts only: ISO code, name, capital, where it is, land neighbours
// (ISO codes) and the capital's time zone. Nothing is fetched. Tested for valid time zones and
// neighbours that list each other (src/__tests__/omniAnswers.test.ts).

export interface Country {
  code: string;
  name: string;
  capital: string;
  region: string;
  neighbours: string[];
  tz: string;
  aliases: string[];
}

// code|name|capital|region|neighbours|tz|aliases
const RAW = `AF|Afghanistan|Kabul|Central Asia|CN IR PK TJ TM UZ|Asia/Kabul|
AL|Albania|Tirana|Southeast Europe|GR ME MK XK|Europe/Tirane|
DZ|Algeria|Algiers|North Africa|LY ML MR MA NE TN|Africa/Algiers|
AD|Andorra|Andorra la Vella|Southern Europe|FR ES|Europe/Andorra|
AO|Angola|Luanda|Central Africa|CD CG NA ZM|Africa/Luanda|
AG|Antigua and Barbuda|St. John's|the Caribbean||America/Antigua|antigua
AR|Argentina|Buenos Aires|South America|BO BR CL PY UY|America/Argentina/Buenos_Aires|
AM|Armenia|Yerevan|Western Asia|AZ GE IR TR|Asia/Yerevan|
AU|Australia|Canberra|Oceania||Australia/Sydney|
AT|Austria|Vienna|Central Europe|CZ DE HU IT LI SK SI CH|Europe/Vienna|
AZ|Azerbaijan|Baku|Western Asia|AM GE IR RU TR|Asia/Baku|
BS|Bahamas|Nassau|the Caribbean||America/Nassau|the bahamas
BH|Bahrain|Manama|the Middle East||Asia/Bahrain|
BD|Bangladesh|Dhaka|South Asia|IN MM|Asia/Dhaka|
BB|Barbados|Bridgetown|the Caribbean||America/Barbados|
BY|Belarus|Minsk|Eastern Europe|LV LT PL RU UA|Europe/Minsk|
BE|Belgium|Brussels|Western Europe|FR DE LU NL|Europe/Brussels|
BZ|Belize|Belmopan|Central America|GT MX|America/Belize|
BJ|Benin|Porto-Novo|West Africa|BF NE NG TG|Africa/Porto-Novo|
BT|Bhutan|Thimphu|South Asia|CN IN|Asia/Thimphu|
BO|Bolivia|Sucre|South America|AR BR CL PY PE|America/La_Paz|
BA|Bosnia and Herzegovina|Sarajevo|Southeast Europe|HR ME RS|Europe/Sarajevo|bosnia
BW|Botswana|Gaborone|Southern Africa|NA ZA ZM ZW|Africa/Gaborone|
BR|Brazil|Brasília|South America|AR BO CO GY PY PE SR UY VE|America/Sao_Paulo|brasil
BN|Brunei|Bandar Seri Begawan|Southeast Asia|MY|Asia/Brunei|
BG|Bulgaria|Sofia|Southeast Europe|GR MK RO RS TR|Europe/Sofia|
BF|Burkina Faso|Ouagadougou|West Africa|BJ CI GH ML NE TG|Africa/Ouagadougou|
BI|Burundi|Gitega|East Africa|CD RW TZ|Africa/Bujumbura|
CV|Cape Verde|Praia|West Africa||Atlantic/Cape_Verde|cabo verde
KH|Cambodia|Phnom Penh|Southeast Asia|LA TH VN|Asia/Phnom_Penh|
CM|Cameroon|Yaoundé|Central Africa|CF TD CG GQ GA NG|Africa/Douala|
CA|Canada|Ottawa|North America|US|America/Toronto|
CF|Central African Republic|Bangui|Central Africa|CM TD CD CG SS SD|Africa/Bangui|car
TD|Chad|N'Djamena|Central Africa|CM CF LY NE NG SD|Africa/Ndjamena|
CL|Chile|Santiago|South America|AR BO PE|America/Santiago|
CN|China|Beijing|East Asia|AF BT IN KZ KP KG LA MN MM NP PK RU TJ VN HK MO|Asia/Shanghai|prc
CO|Colombia|Bogotá|South America|BR EC PA PE VE|America/Bogota|
KM|Comoros|Moroni|East Africa||Indian/Comoro|
CG|Republic of the Congo|Brazzaville|Central Africa|AO CM CF CD GA|Africa/Brazzaville|congo,congo-brazzaville
CD|DR Congo|Kinshasa|Central Africa|AO BI CF CG RW SS TZ UG ZM|Africa/Kinshasa|democratic republic of the congo,drc,congo-kinshasa
CR|Costa Rica|San José|Central America|NI PA|America/Costa_Rica|
CI|Côte d'Ivoire|Yamoussoukro|West Africa|BF GH GN LR ML|Africa/Abidjan|ivory coast,cote divoire
HR|Croatia|Zagreb|Southeast Europe|BA HU ME RS SI|Europe/Zagreb|
CU|Cuba|Havana|the Caribbean||America/Havana|
CY|Cyprus|Nicosia|the Eastern Mediterranean||Asia/Nicosia|
CZ|Czechia|Prague|Central Europe|AT DE PL SK|Europe/Prague|czech republic
DK|Denmark|Copenhagen|Northern Europe|DE|Europe/Copenhagen|
DJ|Djibouti|Djibouti|East Africa|ER ET SO|Africa/Djibouti|
DM|Dominica|Roseau|the Caribbean||America/Dominica|
DO|Dominican Republic|Santo Domingo|the Caribbean|HT|America/Santo_Domingo|
EC|Ecuador|Quito|South America|CO PE|America/Guayaquil|
EG|Egypt|Cairo|North Africa|IL LY PS SD|Africa/Cairo|
SV|El Salvador|San Salvador|Central America|GT HN|America/El_Salvador|
GQ|Equatorial Guinea|Malabo|Central Africa|CM GA|Africa/Malabo|
ER|Eritrea|Asmara|East Africa|DJ ET SD|Africa/Asmara|
EE|Estonia|Tallinn|Northern Europe|LV RU|Europe/Tallinn|
SZ|Eswatini|Mbabane|Southern Africa|MZ ZA|Africa/Mbabane|swaziland
ET|Ethiopia|Addis Ababa|East Africa|DJ ER KE SO SS SD|Africa/Addis_Ababa|
FJ|Fiji|Suva|Oceania||Pacific/Fiji|
FI|Finland|Helsinki|Northern Europe|NO SE RU|Europe/Helsinki|
FR|France|Paris|Western Europe|AD BE DE IT LU MC ES CH|Europe/Paris|
GA|Gabon|Libreville|Central Africa|CM CG GQ|Africa/Libreville|
GM|Gambia|Banjul|West Africa|SN|Africa/Banjul|the gambia
GE|Georgia|Tbilisi|Western Asia|AM AZ RU TR|Asia/Tbilisi|
DE|Germany|Berlin|Central Europe|AT BE CZ DK FR LU NL PL CH|Europe/Berlin|deutschland
GH|Ghana|Accra|West Africa|BF CI TG|Africa/Accra|
GR|Greece|Athens|Southern Europe|AL BG MK TR|Europe/Athens|
GL|Greenland|Nuuk|North America||America/Nuuk|
GD|Grenada|St. George's|the Caribbean||America/Grenada|
GT|Guatemala|Guatemala City|Central America|BZ SV HN MX|America/Guatemala|
GN|Guinea|Conakry|West Africa|CI GW LR ML SN SL|Africa/Conakry|
GW|Guinea-Bissau|Bissau|West Africa|GN SN|Africa/Bissau|
GY|Guyana|Georgetown|South America|BR SR VE|America/Guyana|
HT|Haiti|Port-au-Prince|the Caribbean|DO|America/Port-au-Prince|
HN|Honduras|Tegucigalpa|Central America|SV GT NI|America/Tegucigalpa|
HK|Hong Kong|Hong Kong|East Asia|CN|Asia/Hong_Kong|
HU|Hungary|Budapest|Central Europe|AT HR RO RS SK SI UA|Europe/Budapest|
IS|Iceland|Reykjavík|Northern Europe||Atlantic/Reykjavik|
IN|India|New Delhi|South Asia|BD BT CN MM NP PK|Asia/Kolkata|
ID|Indonesia|Jakarta|Southeast Asia|MY PG TL|Asia/Jakarta|
IR|Iran|Tehran|the Middle East|AF AM AZ IQ PK TR TM|Asia/Tehran|
IQ|Iraq|Baghdad|the Middle East|IR JO KW SA SY TR|Asia/Baghdad|
IE|Ireland|Dublin|Northern Europe|GB|Europe/Dublin|eire
IL|Israel|Jerusalem|the Middle East|EG JO LB PS SY|Asia/Jerusalem|
IT|Italy|Rome|Southern Europe|AT FR SM SI CH VA|Europe/Rome|italia
JM|Jamaica|Kingston|the Caribbean||America/Jamaica|
JP|Japan|Tokyo|East Asia||Asia/Tokyo|
JO|Jordan|Amman|the Middle East|IQ IL PS SA SY|Asia/Amman|
KZ|Kazakhstan|Astana|Central Asia|CN KG RU TM UZ|Asia/Almaty|
KE|Kenya|Nairobi|East Africa|ET SO SS TZ UG|Africa/Nairobi|
KI|Kiribati|Tarawa|Oceania||Pacific/Tarawa|
KP|North Korea|Pyongyang|East Asia|CN KR RU|Asia/Pyongyang|
KR|South Korea|Seoul|East Asia|KP|Asia/Seoul|korea
XK|Kosovo|Pristina|Southeast Europe|AL ME MK RS|Europe/Belgrade|
KW|Kuwait|Kuwait City|the Middle East|IQ SA|Asia/Kuwait|
KG|Kyrgyzstan|Bishkek|Central Asia|CN KZ TJ UZ|Asia/Bishkek|
LA|Laos|Vientiane|Southeast Asia|KH CN MM TH VN|Asia/Vientiane|
LV|Latvia|Riga|Northern Europe|BY EE LT RU|Europe/Riga|
LB|Lebanon|Beirut|the Middle East|IL SY|Asia/Beirut|
LS|Lesotho|Maseru|Southern Africa|ZA|Africa/Maseru|
LR|Liberia|Monrovia|West Africa|GN CI SL|Africa/Monrovia|
LY|Libya|Tripoli|North Africa|DZ TD EG NE SD TN|Africa/Tripoli|
LI|Liechtenstein|Vaduz|Central Europe|AT CH|Europe/Vaduz|
LT|Lithuania|Vilnius|Northern Europe|BY LV PL RU|Europe/Vilnius|
LU|Luxembourg|Luxembourg|Western Europe|BE FR DE|Europe/Luxembourg|
MO|Macau|Macau|East Asia|CN|Asia/Macau|macao
MG|Madagascar|Antananarivo|East Africa||Indian/Antananarivo|
MW|Malawi|Lilongwe|Southern Africa|MZ TZ ZM|Africa/Blantyre|
MY|Malaysia|Kuala Lumpur|Southeast Asia|BN ID TH|Asia/Kuala_Lumpur|
MV|Maldives|Malé|South Asia||Indian/Maldives|
ML|Mali|Bamako|West Africa|DZ BF GN CI MR NE SN|Africa/Bamako|
MT|Malta|Valletta|Southern Europe||Europe/Malta|
MH|Marshall Islands|Majuro|Oceania||Pacific/Majuro|
MR|Mauritania|Nouakchott|West Africa|DZ ML SN|Africa/Nouakchott|
MU|Mauritius|Port Louis|East Africa||Indian/Mauritius|
MX|Mexico|Mexico City|North America|BZ GT US|America/Mexico_City|méxico
FM|Micronesia|Palikir|Oceania||Pacific/Pohnpei|
MD|Moldova|Chișinău|Eastern Europe|RO UA|Europe/Chisinau|
MC|Monaco|Monaco|Western Europe|FR|Europe/Monaco|
MN|Mongolia|Ulaanbaatar|East Asia|CN RU|Asia/Ulaanbaatar|
ME|Montenegro|Podgorica|Southeast Europe|AL BA HR XK RS|Europe/Podgorica|
MA|Morocco|Rabat|North Africa|DZ|Africa/Casablanca|
MZ|Mozambique|Maputo|Southern Africa|MW ZA SZ TZ ZM ZW|Africa/Maputo|
MM|Myanmar|Naypyidaw|Southeast Asia|BD CN IN LA TH|Asia/Yangon|burma
NA|Namibia|Windhoek|Southern Africa|AO BW ZA ZM|Africa/Windhoek|
NR|Nauru|Yaren|Oceania||Pacific/Nauru|
NP|Nepal|Kathmandu|South Asia|CN IN|Asia/Kathmandu|
NL|Netherlands|Amsterdam|Western Europe|BE DE|Europe/Amsterdam|holland,the netherlands
NZ|New Zealand|Wellington|Oceania||Pacific/Auckland|aotearoa
NI|Nicaragua|Managua|Central America|CR HN|America/Managua|
NE|Niger|Niamey|West Africa|DZ BJ BF TD LY ML NG|Africa/Niamey|
NG|Nigeria|Abuja|West Africa|BJ CM TD NE|Africa/Lagos|
MK|North Macedonia|Skopje|Southeast Europe|AL BG GR XK RS|Europe/Skopje|macedonia
NO|Norway|Oslo|Northern Europe|FI RU SE|Europe/Oslo|
OM|Oman|Muscat|the Middle East|SA AE YE|Asia/Muscat|
PK|Pakistan|Islamabad|South Asia|AF CN IN IR|Asia/Karachi|
PW|Palau|Ngerulmud|Oceania||Pacific/Palau|
PS|Palestine|Ramallah (seat of government)|the Middle East|EG IL JO|Asia/Hebron|state of palestine
PA|Panama|Panama City|Central America|CO CR|America/Panama|
PG|Papua New Guinea|Port Moresby|Oceania|ID|Pacific/Port_Moresby|png
PY|Paraguay|Asunción|South America|AR BO BR|America/Asuncion|
PE|Peru|Lima|South America|BO BR CL CO EC|America/Lima|
PH|Philippines|Manila|Southeast Asia||Asia/Manila|the philippines
PL|Poland|Warsaw|Central Europe|BY CZ DE LT RU SK UA|Europe/Warsaw|polska
PT|Portugal|Lisbon|Southern Europe|ES|Europe/Lisbon|
PR|Puerto Rico|San Juan|the Caribbean||America/Puerto_Rico|
QA|Qatar|Doha|the Middle East|SA|Asia/Qatar|
RO|Romania|Bucharest|Southeast Europe|BG HU MD RS UA|Europe/Bucharest|
RU|Russia|Moscow|Eastern Europe and North Asia|AZ BY CN EE FI GE KZ KP LV LT MN NO PL UA|Europe/Moscow|russian federation
RW|Rwanda|Kigali|East Africa|BI CD TZ UG|Africa/Kigali|
KN|Saint Kitts and Nevis|Basseterre|the Caribbean||America/St_Kitts|st kitts and nevis,st kitts
LC|Saint Lucia|Castries|the Caribbean||America/St_Lucia|st lucia
VC|Saint Vincent and the Grenadines|Kingstown|the Caribbean||America/St_Vincent|st vincent
WS|Samoa|Apia|Oceania||Pacific/Apia|
SM|San Marino|San Marino|Southern Europe|IT|Europe/San_Marino|
ST|São Tomé and Príncipe|São Tomé|Central Africa||Africa/Sao_Tome|sao tome
SA|Saudi Arabia|Riyadh|the Middle East|IQ JO KW OM QA AE YE|Asia/Riyadh|ksa
SN|Senegal|Dakar|West Africa|GM GN GW ML MR|Africa/Dakar|
RS|Serbia|Belgrade|Southeast Europe|BA BG HR HU XK ME MK RO|Europe/Belgrade|
SC|Seychelles|Victoria|East Africa||Indian/Mahe|
SL|Sierra Leone|Freetown|West Africa|GN LR|Africa/Freetown|
SG|Singapore|Singapore|Southeast Asia||Asia/Singapore|
SK|Slovakia|Bratislava|Central Europe|AT CZ HU PL UA|Europe/Bratislava|
SI|Slovenia|Ljubljana|Central Europe|AT HR HU IT|Europe/Ljubljana|
SB|Solomon Islands|Honiara|Oceania||Pacific/Guadalcanal|
SO|Somalia|Mogadishu|East Africa|DJ ET KE|Africa/Mogadishu|
ZA|South Africa|Pretoria|Southern Africa|BW LS MZ NA SZ ZW|Africa/Johannesburg|rsa
SS|South Sudan|Juba|East Africa|CF CD ET KE SD UG|Africa/Juba|
ES|Spain|Madrid|Southern Europe|AD FR PT|Europe/Madrid|espana
LK|Sri Lanka|Sri Jayawardenepura Kotte|South Asia||Asia/Colombo|ceylon
SD|Sudan|Khartoum|North Africa|CF TD EG ER ET LY SS|Africa/Khartoum|
SR|Suriname|Paramaribo|South America|BR GY|America/Paramaribo|
SE|Sweden|Stockholm|Northern Europe|FI NO|Europe/Stockholm|
CH|Switzerland|Bern|Central Europe|AT FR DE IT LI|Europe/Zurich|schweiz,suisse
SY|Syria|Damascus|the Middle East|IQ IL JO LB TR|Asia/Damascus|
TW|Taiwan|Taipei|East Asia||Asia/Taipei|
TJ|Tajikistan|Dushanbe|Central Asia|AF CN KG UZ|Asia/Dushanbe|
TZ|Tanzania|Dodoma|East Africa|BI CD KE MW MZ RW UG ZM|Africa/Dar_es_Salaam|
TH|Thailand|Bangkok|Southeast Asia|KH LA MY MM|Asia/Bangkok|
TL|Timor-Leste|Dili|Southeast Asia|ID|Asia/Dili|east timor
TG|Togo|Lomé|West Africa|BJ BF GH|Africa/Lome|
TO|Tonga|Nukuʻalofa|Oceania||Pacific/Tongatapu|
TT|Trinidad and Tobago|Port of Spain|the Caribbean||America/Port_of_Spain|trinidad
TN|Tunisia|Tunis|North Africa|DZ LY|Africa/Tunis|
TR|Türkiye|Ankara|Western Asia and Southeast Europe|AM AZ BG GE GR IR IQ SY|Europe/Istanbul|turkey
TM|Turkmenistan|Ashgabat|Central Asia|AF IR KZ UZ|Asia/Ashgabat|
TV|Tuvalu|Funafuti|Oceania||Pacific/Funafuti|
UG|Uganda|Kampala|East Africa|CD KE RW SS TZ|Africa/Kampala|
UA|Ukraine|Kyiv|Eastern Europe|BY HU MD PL RO RU SK|Europe/Kiev|
AE|United Arab Emirates|Abu Dhabi|the Middle East|OM SA|Asia/Dubai|uae,emirates,the uae
GB|United Kingdom|London|Northern Europe|IE|Europe/London|uk,the uk,britain,great britain,england,scotland,wales,northern ireland
US|United States|Washington, D.C.|North America|CA MX|America/New_York|usa,the us,the usa,us,america,united states of america,the united states
UY|Uruguay|Montevideo|South America|AR BR|America/Montevideo|
UZ|Uzbekistan|Tashkent|Central Asia|AF KZ KG TJ TM|Asia/Tashkent|
VU|Vanuatu|Port Vila|Oceania||Pacific/Efate|
VA|Vatican City|Vatican City|Southern Europe|IT|Europe/Vatican|vatican,holy see,the vatican
VE|Venezuela|Caracas|South America|BR CO GY|America/Caracas|
VN|Vietnam|Hanoi|Southeast Asia|KH CN LA|Asia/Ho_Chi_Minh|viet nam
YE|Yemen|Sana'a|the Middle East|OM SA|Asia/Aden|
ZM|Zambia|Lusaka|Southern Africa|AO BW CD MW MZ NA TZ ZW|Africa/Lusaka|
ZW|Zimbabwe|Harare|Southern Africa|BW MZ ZA ZM|Africa/Harare|`;

export const COUNTRIES: Country[] = RAW.split("\n").map((line) => {
  const [code, name, capital, region, n, tz, a] = line.split("|");
  return { code, name, capital, region, neighbours: n ? n.split(" ") : [], tz, aliases: a ? a.split(",") : [] };
});

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

/** Lower case, accents off, "&" as "and", "st." as "st", curly quotes straight. */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/\bst\./g, "st")
    .replace(/[ʻ’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** The capital without a note in brackets ("Ramallah (seat of government)" → "Ramallah"). */
export const capitalName = (c: Country) => c.capital.replace(/\s*\(.*\)$/, "");

const BY_NAME = new Map<string, Country>();
const BY_CAPITAL = new Map<string, Country>();
for (const c of COUNTRIES) {
  for (const n of [c.name, ...c.aliases]) BY_NAME.set(fold(n), c);
  // A city-state's capital is the country itself; "where is Singapore" answers as the country.
  const cap = fold(capitalName(c));
  if (!BY_NAME.has(cap)) BY_CAPITAL.set(cap, c);
}
// Short forms people type for capitals.
for (const [k, code] of [["washington dc", "US"], ["washington d.c.", "US"], ["delhi", "IN"], ["kiev", "UA"], ["la paz", "BO"], ["colombo", "LK"]] as const) {
  BY_CAPITAL.set(k, BY_CODE.get(code)!);
}

export const countryByCode = (code: string) => BY_CODE.get(code);
export const countryByName = (name: string) => BY_NAME.get(fold(name));
export const countryByCapital = (name: string) => BY_CAPITAL.get(fold(name));

/** "Bolivia, Brazil and Chile". */
export function listNames(codes: string[]): string {
  const names = codes.map((c) => BY_CODE.get(c)?.name ?? c);
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

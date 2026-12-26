/** The areas of Dubai we can plan for. Exact addresses get their own point with the live map. */
export const DEPOT = 'Al Quoz';
/** What a company settles once and every plan follows: where vehicles start, and how full the roads are. */
export type Base = {
  depot: string;
  /** Driving time in percent of that on empty roads. */
  traffic: number;
};
/** Until a company says otherwise. The traffic is an estimate, not measured. */
export const BASE: Base = { depot: DEPOT, traffic: 140 };
/** From empty roads to rush hour on the worst day. */
export const TRAFFIC = { from: 100, to: 250, step: 10 };
export const PLACES: Record<string, { at: [lat: number, lon: number]; ar: string }> = {
  'Al Quoz': { at: [25.137, 55.227], ar: 'القوز' },
  'Al Barsha': { at: [25.106, 55.2], ar: 'البرشاء' },
  'Al Mamzar': { at: [25.305, 55.345], ar: 'الممزر' },
  'Al Qusais': { at: [25.277, 55.385], ar: 'القصيص' },
  'Al Warqa': { at: [25.193, 55.405], ar: 'الورقاء' },
  'Bur Dubai': { at: [25.255, 55.295], ar: 'بر دبي' },
  'Business Bay': { at: [25.186, 55.272], ar: 'الخليج التجاري' },
  Deira: { at: [25.271, 55.322], ar: 'ديرة' },
  'Discovery Gardens': { at: [25.04, 55.135], ar: 'ديسكفري جاردنز' },
  'Dubai Marina': { at: [25.08, 55.14], ar: 'مرسى دبي' },
  'International City': { at: [25.165, 55.41], ar: 'المدينة العالمية' },
  'Investment Park': { at: [24.985, 55.175], ar: 'مجمع دبي للاستثمار' },
  'Jebel Ali': { at: [25.005, 55.085], ar: 'جبل علي' },
  Jumeirah: { at: [25.204, 55.243], ar: 'جميرا' },
  Mirdif: { at: [25.22, 55.42], ar: 'مردف' },
  'Motor City': { at: [25.045, 55.235], ar: 'موتور سيتي' },
  'Ras Al Khor': { at: [25.18, 55.35], ar: 'رأس الخور' },
  'Silicon Oasis': { at: [25.121, 55.38], ar: 'واحة السيليكون' },
};

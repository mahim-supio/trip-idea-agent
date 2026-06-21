import type { FlightOption, FlightProvider, FlightQuery } from "./types";

// Rough per-person round-trip base fares (USD) keyed by region, so pricing is
// deterministic and explainable without a real flights API.
const REGION_BASE: Record<string, number> = {
  Caribbean: 480,
  "North America": 300,
  Europe: 750,
  Africa: 950,
  Asia: 1250,
};

const DESTINATION_REGION: Record<string, string> = {
  aruba: "Caribbean",
  "turks and caicos": "Caribbean",
  "riviera maya (cancun area)": "Caribbean",
  cancun: "Caribbean",
  lisbon: "Europe",
  porto: "Europe",
  "san sebastian": "Europe",
  seville: "Europe",
  bologna: "Europe",
  puglia: "Europe",
  "azores (sao miguel)": "Europe",
  madeira: "Europe",
  paros: "Europe",
  scottsdale: "North America",
  orlando: "North America",
  tokyo: "Asia",
  marrakech: "Africa",
};

// West-coast origins pay more to Europe/Africa, less within North America.
const ORIGIN_MULTIPLIER: Record<string, Partial<Record<string, number>>> = {
  sfo: { Europe: 1.25, Africa: 1.3, Asia: 0.85, Caribbean: 1.2 },
  lax: { Europe: 1.25, Africa: 1.3, Asia: 0.85, Caribbean: 1.2 },
  jfk: { Europe: 0.9, Caribbean: 0.85, Asia: 1.15 },
  ewr: { Europe: 0.9, Caribbean: 0.85, Asia: 1.15 },
  bos: { Europe: 0.92, Caribbean: 0.9 },
};

function regionFor(destination: string): string {
  const key = destination.trim().toLowerCase();
  if (DESTINATION_REGION[key]) return DESTINATION_REGION[key];
  const partial = Object.keys(DESTINATION_REGION).find(
    (k) => key.includes(k) || k.includes(key)
  );
  return partial ? DESTINATION_REGION[partial] : "Europe";
}

function multiplier(origin: string, region: string): number {
  const key = origin.trim().toLowerCase();
  const table = ORIGIN_MULTIPLIER[key];
  return (table && table[region]) ?? 1;
}

export const flightProvider: FlightProvider = {
  search(query: FlightQuery): FlightOption[] {
    const region = regionFor(query.destination);
    const base = REGION_BASE[region] ?? 700;
    const mult = multiplier(query.origin, region);
    const perPerson = Math.round((base * mult) / 5) * 5;

    const nonstop: FlightOption = {
      carrierMock: "MockAir Nonstop",
      roundTripPricePerPerson: perPerson,
      roundTripPriceTotal: perPerson * query.passengers,
      passengers: query.passengers,
      stops: 0,
      note: `Mock fare from ${query.origin.toUpperCase()} to ${query.destination}.`,
    };

    const valuePer = Math.round((perPerson * 0.8) / 5) * 5;
    const value: FlightOption = {
      carrierMock: "BudgetJet (1 stop)",
      roundTripPricePerPerson: valuePer,
      roundTripPriceTotal: valuePer * query.passengers,
      passengers: query.passengers,
      stops: 1,
      note: "Cheaper itinerary with one connection.",
    };

    return [value, nonstop];
  },
};

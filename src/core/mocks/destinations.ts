import type {
  DestinationProvider,
  DestinationQuery,
  DestinationRecord,
  ScoredDestination,
} from "./types";

export const DESTINATIONS: DestinationRecord[] = [
  {
    name: "Aruba",
    country: "Aruba",
    region: "Caribbean",
    vibes: ["beach", "relaxing", "warm", "resort"],
    goodMonths: [1, 2, 3, 4, 11, 12],
    warm: true,
    walkable: false,
    foodScene: 3,
    touristyLevel: 4,
    romantic: true,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 280,
    nearby: ["Curacao", "Bonaire"],
    note: "Reliable dry-season sun, calm beaches, easy nonstop from the US East Coast.",
  },
  {
    name: "Turks and Caicos",
    country: "Turks and Caicos",
    region: "Caribbean",
    vibes: ["beach", "relaxing", "warm", "luxury"],
    goodMonths: [1, 2, 3, 4, 5, 11, 12],
    warm: true,
    walkable: false,
    foodScene: 3,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 420,
    nearby: ["Bahamas"],
    note: "Grace Bay is consistently rated among the best beaches; quieter than Cancun.",
  },
  {
    name: "Riviera Maya (Cancun area)",
    country: "Mexico",
    region: "Caribbean",
    vibes: ["beach", "warm", "resort", "family"],
    goodMonths: [1, 2, 3, 4, 5, 11, 12],
    warm: true,
    walkable: false,
    foodScene: 4,
    touristyLevel: 5,
    romantic: false,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 230,
    nearby: ["Tulum", "Cozumel"],
    note: "All-inclusive resorts with pools and kids' clubs; strong value for families.",
  },
  {
    name: "Lisbon",
    country: "Portugal",
    region: "Europe",
    vibes: ["city", "walkable", "food", "culture"],
    goodMonths: [4, 5, 6, 9, 10],
    warm: false,
    walkable: true,
    foodScene: 5,
    touristyLevel: 4,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 190,
    nearby: ["Porto", "Sintra", "Azores", "Madeira", "Seville"],
    note: "Walkable hills, great seafood and pastries, strong boutique-hotel scene.",
  },
  {
    name: "Porto",
    country: "Portugal",
    region: "Europe",
    vibes: ["city", "walkable", "food", "wine"],
    goodMonths: [4, 5, 6, 9, 10],
    warm: false,
    walkable: true,
    foodScene: 4,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 160,
    nearby: ["Lisbon", "Douro Valley"],
    note: "Compact riverfront city, port wine cellars, cheaper than Lisbon.",
  },
  {
    name: "San Sebastian",
    country: "Spain",
    region: "Europe",
    vibes: ["city", "walkable", "food", "beach"],
    goodMonths: [5, 6, 7, 8, 9],
    warm: false,
    walkable: true,
    foodScene: 5,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 240,
    nearby: ["Bilbao", "Bordeaux"],
    note: "Pintxos capital with a city beach; elite food scene in a small walkable core.",
  },
  {
    name: "Seville",
    country: "Spain",
    region: "Europe",
    vibes: ["city", "walkable", "food", "culture", "warm"],
    goodMonths: [3, 4, 5, 10, 11],
    warm: true,
    walkable: true,
    foodScene: 4,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 170,
    nearby: ["Lisbon", "Madrid", "Granada"],
    note: "Atmospheric old town, tapas, flamenco; warm and walkable in shoulder season.",
  },
  {
    name: "Bologna",
    country: "Italy",
    region: "Europe",
    vibes: ["city", "walkable", "food"],
    goodMonths: [4, 5, 6, 9, 10],
    warm: false,
    walkable: true,
    foodScene: 5,
    touristyLevel: 2,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 180,
    nearby: ["Florence", "Modena", "Parma"],
    note: "Italy's food capital, porticoed walkable center, far less touristy than Florence.",
  },
  {
    name: "Puglia",
    country: "Italy",
    region: "Europe",
    vibes: ["romantic", "food", "coast", "quiet"],
    goodMonths: [5, 6, 9, 10],
    warm: true,
    walkable: false,
    foodScene: 5,
    touristyLevel: 2,
    romantic: true,
    kidFriendly: false,
    poolCommon: true,
    baseHotelPerNight: 260,
    nearby: ["Matera", "Bari"],
    note: "Whitewashed towns and masseria stays; romantic and refreshingly under-touristed.",
  },
  {
    name: "Azores (Sao Miguel)",
    country: "Portugal",
    region: "Europe",
    vibes: ["nature", "quiet", "romantic", "adventure"],
    goodMonths: [5, 6, 7, 8, 9],
    warm: false,
    walkable: false,
    foodScene: 3,
    touristyLevel: 2,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 170,
    nearby: ["Lisbon", "Madeira"],
    note: "Green volcanic island, hot springs and crater lakes; quiet and dramatic.",
  },
  {
    name: "Madeira",
    country: "Portugal",
    region: "Europe",
    vibes: ["nature", "quiet", "romantic", "hiking"],
    goodMonths: [3, 4, 5, 6, 9, 10],
    warm: true,
    walkable: false,
    foodScene: 3,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 160,
    nearby: ["Lisbon", "Azores"],
    note: "Mild year-round, levada hikes and ocean pools; easy add-on from Lisbon.",
  },
  {
    name: "Paros",
    country: "Greece",
    region: "Europe",
    vibes: ["beach", "romantic", "quiet", "warm"],
    goodMonths: [5, 6, 9, 10],
    warm: true,
    walkable: true,
    foodScene: 4,
    touristyLevel: 3,
    romantic: true,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 240,
    nearby: ["Naxos", "Milos"],
    note: "Cyclades charm with a fraction of Santorini's crowds; walkable harbor towns.",
  },
  {
    name: "Scottsdale",
    country: "USA",
    region: "North America",
    vibes: ["warm", "resort", "family", "pool"],
    goodMonths: [3, 4, 5, 10, 11],
    warm: true,
    walkable: false,
    foodScene: 3,
    touristyLevel: 3,
    romantic: false,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 250,
    nearby: ["Phoenix", "Sedona"],
    note: "Desert resort pools and warm spring break weather; short domestic flights.",
  },
  {
    name: "Orlando",
    country: "USA",
    region: "North America",
    vibes: ["warm", "family", "pool", "theme-parks"],
    goodMonths: [2, 3, 4, 10, 11],
    warm: true,
    walkable: false,
    foodScene: 3,
    touristyLevel: 5,
    romantic: false,
    kidFriendly: true,
    poolCommon: true,
    baseHotelPerNight: 180,
    nearby: ["Tampa", "Miami"],
    note: "Family hub with pools and theme parks; lots of budget hotel inventory.",
  },
  {
    name: "Tokyo",
    country: "Japan",
    region: "Asia",
    vibes: ["city", "food", "culture", "walkable"],
    goodMonths: [3, 4, 5, 10, 11],
    warm: false,
    walkable: true,
    foodScene: 5,
    touristyLevel: 4,
    romantic: true,
    kidFriendly: true,
    poolCommon: false,
    baseHotelPerNight: 220,
    nearby: ["Kyoto", "Hakone", "Osaka"],
    note: "World-class food and transit; November brings autumn color and mild days.",
  },
  {
    name: "Marrakech",
    country: "Morocco",
    region: "Africa",
    vibes: ["culture", "warm", "food", "exotic"],
    goodMonths: [3, 4, 5, 10, 11],
    warm: true,
    walkable: true,
    foodScene: 4,
    touristyLevel: 4,
    romantic: true,
    kidFriendly: false,
    poolCommon: true,
    baseHotelPerNight: 150,
    nearby: ["Lisbon", "Seville"],
    note: "Riads, souks and warm weather; a short hop from Lisbon or southern Spain.",
  },
];

function monthFit(record: DestinationRecord, month?: number): boolean {
  if (!month) return true;
  return record.goodMonths.includes(month);
}

export const destinationProvider: DestinationProvider = {
  find(query: DestinationQuery): ScoredDestination[] {
    const exclude = (query.exclude ?? []).map((e) => e.toLowerCase());
    const near = query.near?.toLowerCase();

    const scored = DESTINATIONS.map((record): ScoredDestination => {
      const reasons: string[] = [];
      let score = 0;

      if (query.vibes?.length) {
        const hits = query.vibes.filter((v) =>
          record.vibes.some((rv) => rv.toLowerCase() === v.toLowerCase())
        );
        score += hits.length * 2;
        if (hits.length) reasons.push(`matches vibes: ${hits.join(", ")}`);
      }
      if (query.region && record.region.toLowerCase() === query.region.toLowerCase()) {
        score += 3;
        reasons.push(`in requested region ${record.region}`);
      }
      if (query.requiresWarmWeather && record.warm) {
        score += 2;
        reasons.push("reliably warm");
      }
      if (query.walkable && record.walkable) {
        score += 2;
        reasons.push("walkable");
      }
      if (query.romantic && record.romantic) {
        score += 2;
        reasons.push("romantic");
      }
      if (query.kidFriendly && record.kidFriendly) {
        score += 2;
        reasons.push("kid-friendly");
      }
      if (query.avoidTouristy) {
        score += (5 - record.touristyLevel);
        if (record.touristyLevel <= 2) reasons.push("low tourist density");
      }
      if (monthFit(record, query.month)) {
        score += 1;
      } else {
        score -= 2;
        reasons.push("note: outside its best months");
      }
      if (near && record.nearby.some((n) => n.toLowerCase() === near)) {
        score += 4;
        reasons.push(`close to ${query.near}`);
      }
      if (query.maxHotelPerNight && record.baseHotelPerNight <= query.maxHotelPerNight) {
        score += 1;
      }

      return { ...record, matchScore: score, matchReasons: reasons };
    });

    return scored
      .filter((d) => !exclude.includes(d.name.toLowerCase()))
      .filter((d) => !(near && d.name.toLowerCase() === near))
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, query.limit ?? 3);
  },
};

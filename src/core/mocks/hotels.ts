import { DESTINATIONS } from "./destinations";
import type { HotelOption, HotelProvider, HotelQuery } from "./types";

function baseRateFor(destination: string): number {
  const key = destination.trim().toLowerCase();
  const exact = DESTINATIONS.find((d) => d.name.toLowerCase() === key);
  if (exact) return exact.baseHotelPerNight;
  const partial = DESTINATIONS.find(
    (d) => key.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(key)
  );
  return partial ? partial.baseHotelPerNight : 200;
}

function poolCommonFor(destination: string): boolean {
  const key = destination.trim().toLowerCase();
  const rec = DESTINATIONS.find((d) => d.name.toLowerCase() === key);
  return rec ? rec.poolCommon : true;
}

export const hotelProvider: HotelProvider = {
  search(query: HotelQuery): HotelOption[] {
    const base = baseRateFor(query.destination);
    const wantsPool = (query.amenities ?? []).some((a) => a.toLowerCase().includes("pool"));
    const familySized = query.children > 0 || query.adults > 2;
    const poolAvailable = poolCommonFor(query.destination) || wantsPool;

    const tiers: Array<{ style: string; factor: number; extras: string[] }> = [
      { style: "Boutique", factor: 1.0, extras: ["central", "design-forward"] },
      { style: "Value", factor: 0.7, extras: ["clean", "well-located"] },
      { style: "Upscale", factor: 1.6, extras: ["spa", "concierge"] },
    ];

    const options = tiers.map((tier): HotelOption => {
      const familyUplift = familySized ? 1.25 : 1;
      const perNight = Math.round((base * tier.factor * familyUplift) / 5) * 5;
      const amenities = [...tier.extras];
      if (poolAvailable) amenities.push("pool");
      if (familySized) amenities.push("family room");
      return {
        hotelMock: `${query.destination} ${tier.style} (mock)`,
        style: tier.style,
        perNight,
        nights: query.nights,
        total: perNight * query.nights,
        amenities,
      };
    });

    const filtered = options
      .filter((o) => !query.maxPerNight || o.perNight <= query.maxPerNight)
      .filter((o) => !wantsPool || o.amenities.includes("pool"));

    const result = filtered.length > 0 ? filtered : options;
    return result.sort((a, b) => a.perNight - b.perNight);
  },
};

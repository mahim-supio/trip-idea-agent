// Provider interfaces. Mocks implement these today; a real travel API can be
// dropped in later by implementing the same shape, no tool/agent changes.

export interface DestinationRecord {
  name: string;
  country: string;
  region: string;
  vibes: string[];
  goodMonths: number[]; // 1-12
  warm: boolean;
  walkable: boolean;
  foodScene: number; // 1-5
  touristyLevel: number; // 1-5 (5 = very touristy)
  romantic: boolean;
  kidFriendly: boolean;
  poolCommon: boolean;
  baseHotelPerNight: number; // baseline nightly rate, USD
  nearby: string[];
  note: string;
}

export interface DestinationQuery {
  vibes?: string[];
  region?: string;
  month?: number;
  requiresWarmWeather?: boolean;
  walkable?: boolean;
  avoidTouristy?: boolean;
  romantic?: boolean;
  kidFriendly?: boolean;
  near?: string;
  exclude?: string[];
  maxHotelPerNight?: number;
  limit?: number;
}

export interface ScoredDestination extends DestinationRecord {
  matchScore: number;
  matchReasons: string[];
}

export interface DestinationProvider {
  find(query: DestinationQuery): ScoredDestination[];
}

export interface FlightQuery {
  origin: string;
  destination: string;
  passengers: number;
  month?: number;
}

export interface FlightOption {
  carrierMock: string;
  roundTripPricePerPerson: number;
  roundTripPriceTotal: number;
  passengers: number;
  stops: number;
  note: string;
}

export interface FlightProvider {
  search(query: FlightQuery): FlightOption[];
}

export interface HotelQuery {
  destination: string;
  nights: number;
  adults: number;
  children: number;
  amenities?: string[];
  maxPerNight?: number;
}

export interface HotelOption {
  hotelMock: string;
  style: string;
  perNight: number;
  nights: number;
  total: number;
  amenities: string[];
}

export interface HotelProvider {
  search(query: HotelQuery): HotelOption[];
}

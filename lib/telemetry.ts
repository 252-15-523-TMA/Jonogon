import { getCached, setCached } from "./ttl-cache";

export type CityTelemetry = {
  city: string;
  cityBn: string;
  lat: number;
  lng: number;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  usAqi: number;
  pm25: number;
  pm10: number;
  aqiStatusEn: "Good" | "Moderate" | "Unhealthy for Sensitive" | "Unhealthy";
  aqiStatusBn: string;
  source: "open-meteo-live" | "cached-fallback";
  updatedAt: string;
};

const BANGLADESH_CITIES = [
  { city: "Dhaka", cityBn: "ঢাকা", lat: 23.8103, lng: 90.4125, fallbackAqi: 158, fallbackTemp: 26.4, fallbackPm25: 68.2 },
  { city: "Chattogram", cityBn: "চট্টগ্রাম", lat: 22.3569, lng: 91.7832, fallbackAqi: 102, fallbackTemp: 27.8, fallbackPm25: 36.4 },
  { city: "Sylhet", cityBn: "সিলেট", lat: 24.8949, lng: 91.8687, fallbackAqi: 74, fallbackTemp: 25.1, fallbackPm25: 23.1 },
  { city: "Rajshahi", cityBn: "রাজশাহী", lat: 24.3745, lng: 88.6042, fallbackAqi: 131, fallbackTemp: 26.9, fallbackPm25: 47.6 },
];

function classifyAqi(aqi: number): { en: CityTelemetry["aqiStatusEn"]; bn: string } {
  if (aqi <= 50) return { en: "Good", bn: "ভালো" };
  if (aqi <= 100) return { en: "Moderate", bn: "মাঝারি" };
  if (aqi <= 150) return { en: "Unhealthy for Sensitive", bn: "সংবেদনশীলদের জন্য অস্বাস্থ্যকর" };
  return { en: "Unhealthy", bn: "অস্বাস্থ্যকর" };
}

export async function fetchLiveBangladeshTelemetry(): Promise<CityTelemetry[]> {
  const cacheKey = "telemetry:bd-cities:v1";
  const cached = getCached<CityTelemetry[]>(cacheKey);
  if (cached) return cached;

  const nowIso = new Date().toISOString();

  const results = await Promise.all(
    BANGLADESH_CITIES.map(async (c): Promise<CityTelemetry> => {
      try {
        const [weatherRes, aqiRes] = await Promise.all([
          fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`,
            { signal: AbortSignal.timeout(3500), cache: "no-store" }
          ),
          fetch(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${c.lat}&longitude=${c.lng}&current=us_aqi,pm10,pm2_5`,
            { signal: AbortSignal.timeout(3500), cache: "no-store" }
          ),
        ]);

        if (!weatherRes.ok || !aqiRes.ok) throw new Error("Upstream API failed");

        const weather = (await weatherRes.json()) as {
          current?: { temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number };
        };
        const aqi = (await aqiRes.json()) as {
          current?: { us_aqi?: number; pm10?: number; pm2_5?: number };
        };

        const usAqi = Math.round(aqi.current?.us_aqi ?? c.fallbackAqi);
        const status = classifyAqi(usAqi);

        return {
          city: c.city,
          cityBn: c.cityBn,
          lat: c.lat,
          lng: c.lng,
          temperatureC: Number((weather.current?.temperature_2m ?? c.fallbackTemp).toFixed(1)),
          humidityPct: Math.round(weather.current?.relative_humidity_2m ?? 64),
          windKmh: Number((weather.current?.wind_speed_10m ?? 9.5).toFixed(1)),
          usAqi,
          pm25: Number((aqi.current?.pm2_5 ?? c.fallbackPm25).toFixed(1)),
          pm10: Number((aqi.current?.pm10 ?? c.fallbackPm25 * 1.4).toFixed(1)),
          aqiStatusEn: status.en,
          aqiStatusBn: status.bn,
          source: "open-meteo-live",
          updatedAt: nowIso,
        };
      } catch {
        const status = classifyAqi(c.fallbackAqi);
        return {
          city: c.city,
          cityBn: c.cityBn,
          lat: c.lat,
          lng: c.lng,
          temperatureC: c.fallbackTemp,
          humidityPct: 64,
          windKmh: 9.2,
          usAqi: c.fallbackAqi,
          pm25: c.fallbackPm25,
          pm10: Number((c.fallbackPm25 * 1.38).toFixed(1)),
          aqiStatusEn: status.en,
          aqiStatusBn: status.bn,
          source: "cached-fallback",
          updatedAt: nowIso,
        };
      }
    })
  );

  return setCached(cacheKey, results, 5 * 60 * 1000);
}

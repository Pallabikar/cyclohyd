import { Request, Response, NextFunction } from "express";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import { env } from "../config/env";

interface ILocalityMock {
  name: string;
  lat: number;
  lng: number;
}

const HYDERABAD_LOCALITIES: ILocalityMock[] = [
  { name: "Gachibowli, Hyderabad", lat: 17.4401, lng: 78.3489 },
  { name: "Hitech City, Hyderabad", lat: 17.4483, lng: 78.3814 },
  { name: "Madhapur, Hyderabad", lat: 17.4485, lng: 78.3908 },
  { name: "Jubilee Hills, Hyderabad", lat: 17.4317, lng: 78.4002 },
  { name: "Kondapur, Hyderabad", lat: 17.4622, lng: 78.3582 },
  { name: "Kukatpally, Hyderabad", lat: 17.4948, lng: 78.4011 },
  { name: "Begumpet, Hyderabad", lat: 17.4447, lng: 78.4664 },
  { name: "Banjara Hills, Hyderabad", lat: 17.4176, lng: 78.4347 },
  { name: "Secunderabad, Hyderabad", lat: 17.4399, lng: 78.4983 },
  { name: "Hyderabad City Center", lat: 17.385, lng: 78.4867 },
];

/**
 * Geocodes a locality string to coordinates using Google Maps Geocoding API.
 * Falls back to a local database of Hyderabad regions if the API key is not present.
 */
export const searchLocation = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const query = req.query.query as string;

  if (!query) {
    return next(new AppError("Locality query parameter is required.", 400));
  }

  // 1. If a Google Maps API Key is configured, attempt to hit the Geocoding API
  // We'll bypass it if it matches our mock placeholder keys.
  if (env.GOOGLE_MAPS_API_KEY && !env.GOOGLE_MAPS_API_KEY.includes("placeholder")) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        query + ", Hyderabad, Telangana, India"
      )}&key=${env.GOOGLE_MAPS_API_KEY}`;

      const response = await fetch(url);
      const data = (await response.json()) as any; // eslint-disable-line @typescript-eslint/no-explicit-any

      if (data.status === "OK" && data.results && data.results.length > 0) {
        const result = data.results[0];
        const location = result.geometry.location;
        return sendSuccess(res, [
          {
            formattedAddress: result.formatted_address,
            lat: location.lat,
            lng: location.lng,
          },
        ]);
      }
    } catch (error) {
      console.error("Google Geocoding API failed, falling back to local mocks:", error);
    }
  }

  // 2. Local fallback: Filter pre-mapped regions by string match
  const normalizedQuery = query.toLowerCase().trim();
  const matches = HYDERABAD_LOCALITIES.filter((loc) =>
    loc.name.toLowerCase().includes(normalizedQuery)
  );

  const formattedResults = matches.map((match) => ({
    formattedAddress: match.name,
    lat: match.lat,
    lng: match.lng,
  }));

  return sendSuccess(res, formattedResults);
});

/**
 * Thin wrapper around Google Maps Geocoding API that takes a locality search string
 * and returns { lat, lng, formattedAddress } for autocomplete suggestions.
 */
export const geocodeLocation = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const query = req.query.query as string;

  if (!query) {
    return next(new AppError("Locality query parameter is required.", 400));
  }

  // 1. If a Google Maps API Key is configured, attempt to hit the Geocoding API
  if (env.GOOGLE_MAPS_API_KEY && !env.GOOGLE_MAPS_API_KEY.includes("placeholder")) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        query + ", Hyderabad, Telangana, India"
      )}&key=${env.GOOGLE_MAPS_API_KEY}`;

      const response = await fetch(url);
      const data = (await response.json()) as any;

      if (data.status === "OK" && data.results && data.results.length > 0) {
        const results = data.results.map((result: any) => ({
          formattedAddress: result.formatted_address,
          lat: result.geometry.location.lat,
          lng: result.geometry.location.lng,
        }));
        return sendSuccess(res, results);
      }
    } catch (error) {
      console.error("Google Geocoding API failed, falling back to local mocks:", error);
    }
  }

  // 2. Local fallback: Filter pre-mapped regions by string match
  const normalizedQuery = query.toLowerCase().trim();
  const matches = HYDERABAD_LOCALITIES.filter((loc) =>
    loc.name.toLowerCase().includes(normalizedQuery)
  );

  const formattedResults = matches.map((match) => ({
    formattedAddress: match.name,
    lat: match.lat,
    lng: match.lng,
  }));

  return sendSuccess(res, formattedResults);
});


import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { Cycle } from "../models/Cycle";
import { Vendor } from "../models/Vendor";
import { ServiceZone } from "../models/ServiceZone";
import { User } from "../models/User";

describe("CycloHyd Location & Discovery API Integration Tests", () => {
  let testVendorId: string;
  let cycle1Id: string;
  let cycle2Id: string;

  beforeAll(async () => {
    // Connect to local test database
    const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/cyclohyd_test";
    await mongoose.connect(mongoUri);

    // Clean models
    await User.deleteMany({});
    await Vendor.deleteMany({});
    await Cycle.deleteMany({});
    await ServiceZone.deleteMany({});

    // 1. Seed active service zone (Gachibowli Area Girth)
    await ServiceZone.create({
      name: "Hyderabad Tech Zone",
      zone: {
        type: "Polygon",
        coordinates: [
          [
            [78.3000, 17.4000],
            [78.4000, 17.4000],
            [78.4000, 17.5000],
            [78.3000, 17.5000],
            [78.3000, 17.4000], // close loop
          ],
        ],
      },
      isActive: true,
    });

    // 2. Create a test vendor
    const user = await User.create({
      name: "Discovery Vendor",
      email: "discovery_vendor@test.com",
      phone: "+919999888877",
      passwordHash: "Password123",
      role: "vendor",
      otp: "123456",
      isVerified: true,
    });

    const vendor = await Vendor.create({
      user: user._id,
      businessName: "Discovery Rentals",
      kycDocuments: {
        documentType: "aadhaar",
        documentUrl: "https://cloudinary.com/doc.pdf",
        verified: true,
      },
      approvalStatus: "approved",
      payoutDetails: { upiId: "vendor@upi" },
    });
    testVendorId = vendor._id.toString();

    // 3. Create test cycles inside the service zone
    // Cycle 1: standard cycle at [78.3489, 17.4401] (Gachibowli coordinates)
    const cycle1 = await Cycle.create({
      vendor: testVendorId,
      type: "standard",
      hourlyRate: 40,
      dailyRate: 200,
      status: "available",
      currentLocation: {
        type: "Point",
        coordinates: [78.3489, 17.4401],
      },
    });
    cycle1Id = cycle1._id.toString();

    // Cycle 2: electric cycle at [78.3814, 17.4483] (Hitech City coordinates)
    const cycle2 = await Cycle.create({
      vendor: testVendorId,
      type: "electric",
      hourlyRate: 80,
      dailyRate: 500,
      status: "available",
      currentLocation: {
        type: "Point",
        coordinates: [78.3814, 17.4483],
      },
    });
    cycle2Id = cycle2._id.toString();
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  describe("GET /api/locations/geocode", () => {
    it("should return geocoding suggestions for Hyderabad localities (fallback check)", async () => {
      const res = await request(app)
        .get("/api/locations/geocode")
        .query({ query: "Gachibowli" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0]).toHaveProperty("formattedAddress");
      expect(res.body.data[0]).toHaveProperty("lat");
      expect(res.body.data[0]).toHaveProperty("lng");
    });

    it("should return a 400 validation error if query parameter is empty", async () => {
      const res = await request(app)
        .get("/api/locations/geocode")
        .query({ query: "" });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain("Validation Error");
    });
  });

  describe("GET /api/cycles/nearby", () => {
    it("should reject queries with missing lat/lng parameters", async () => {
      const res = await request(app).get("/api/cycles/nearby");
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should reject queries with out-of-bound latitude", async () => {
      const res = await request(app)
        .get("/api/cycles/nearby")
        .query({ lat: 95, lng: 78.3489 });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should return empty array with serviceable message if coords fall outside active zones", async () => {
      // Coords [73.0, 15.0] is in Goa, far outside Hyderabad Tech Zone
      const res = await request(app)
        .get("/api/cycles/nearby")
        .query({ lat: 15.0, lng: 73.0 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
      expect(res.body.message).toBe("CycloHyd isn't available in this area yet");
    });

    it("should return available cycles sorted by distance inside active zone", async () => {
      // Query close to Cycle 1 (Gachibowli [78.3489, 17.4401])
      const res = await request(app)
        .get("/api/cycles/nearby")
        .query({ lat: 17.4400, lng: 78.3480, radius: 5 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(2);

      // Verify computed properties
      const nearest = res.body.data[0];
      expect(nearest.id).toBe(cycle1Id);
      expect(nearest).toHaveProperty("distanceInMeters");
      expect(nearest).toHaveProperty("distanceKm");
      expect(nearest).toHaveProperty("durationMins");

      const secondNearest = res.body.data[1];
      expect(secondNearest.id).toBe(cycle2Id);
      expect(secondNearest.distanceInMeters).toBeGreaterThan(nearest.distanceInMeters);
    });

    it("should filter cycles by optional type parameter", async () => {
      const res = await request(app)
        .get("/api/cycles/nearby")
        .query({ lat: 17.4400, lng: 78.3480, radius: 5, type: "electric" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].id).toBe(cycle2Id);
      expect(res.body.data[0].type).toBe("electric");
    });
  });
});

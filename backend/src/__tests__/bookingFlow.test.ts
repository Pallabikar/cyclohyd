import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { User } from "../models/User";
import { Cycle } from "../models/Cycle";
import { Booking } from "../models/Booking";
import { Vendor } from "../models/Vendor";
import { ServiceZone } from "../models/ServiceZone";

describe("CycloHyd Booking Lifecycle Integration Test", () => {
  let customerToken: string;
  let cycleId: string;
  let bookingId: string;

  beforeAll(async () => {
    // Connect to local test database
    const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/cyclohyd_test";
    await mongoose.connect(mongoUri);

    // Clean tables
    await User.deleteMany({});
    await Vendor.deleteMany({});
    await Cycle.deleteMany({});
    await Booking.deleteMany({});
    await ServiceZone.deleteMany({});

    // Seed Hyderabad operational geofence
    await ServiceZone.create({
      name: "Hyderabad Core",
      zone: {
        type: "Polygon",
        coordinates: [
          [
            [78.3, 17.3],
            [78.5, 17.3],
            [78.5, 17.5],
            [78.3, 17.5],
            [78.3, 17.3],
          ],
        ],
      },
      isActive: true,
    });
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  it("should register a new customer and verify their profile", async () => {
    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Test Customer",
      email: "customer@test.com",
      phone: "+919988776655",
      password: "Password123",
      role: "customer",
    });

    expect(registerRes.status).toBe(210);
    expect(registerRes.body.success).toBe(true);

    const user = await User.findOne({ email: "customer@test.com" });
    expect(user).toBeDefined();
    expect(user?.otp).toBeDefined();

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      phone: "+919988776655",
      otp: user?.otp,
    });
    expect(verifyRes.status).toBe(200);

    // Preload wallet balance for bookings
    const updatedUser = await User.findOne({ email: "customer@test.com" });
    if (updatedUser) {
      updatedUser.walletBalance = 1000;
      await updatedUser.save();
    }
  });

  it("should login the customer and return a session token", async () => {
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "customer@test.com",
      password: "Password123",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    customerToken = loginRes.body.data.accessToken;
    expect(customerToken).toBeDefined();
  });

  it("should register a vendor and list a test cycle", async () => {
    const vendorRegRes = await request(app).post("/api/auth/register").send({
      name: "Test Vendor",
      email: "vendor@test.com",
      phone: "+919988776644",
      password: "Password123",
      role: "vendor",
    });

    expect(vendorRegRes.status).toBe(210);
    expect(vendorRegRes.body.success).toBe(true);

    const user = await User.findOne({ email: "vendor@test.com" });
    expect(user).toBeDefined();
    expect(user?.otp).toBeDefined();

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      phone: "+919988776644",
      otp: user?.otp,
    });
    expect(verifyRes.status).toBe(200);

    const vendor = await Vendor.create({
      user: user?._id,
      businessName: "Test Hub",
      kycDocuments: {
        documentType: "aadhaar",
        documentUrl: "https://cloudinary.com/doc.pdf",
        verified: true,
      },
      approvalStatus: "approved",
      payoutDetails: { upiId: "vendor@upi" },
    });

    const cycle = await Cycle.create({
      vendor: vendor._id,
      type: "geared",
      hourlyRate: 50,
      dailyRate: 300,
      status: "available",
      currentLocation: {
        type: "Point",
        coordinates: [78.35, 17.44],
      },
    });
    cycleId = cycle._id.toString();
  });

  it("should request a rental booking and lock the cycle status", async () => {
    const bookingRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        cycleId,
        startTime: new Date().toISOString(),
      });

    expect(bookingRes.status).toBe(201);
    expect(bookingRes.body.success).toBe(true);
    bookingId = bookingRes.body.data._id;

    const cycle = await Cycle.findById(cycleId);
    expect(cycle?.status).toBe("booked");
  });

  it("should settle the booking payment using wallet balance", async () => {
    const payRes = await request(app)
      .post("/api/payments/wallet-pay")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        bookingId,
      });

    expect(payRes.status).toBe(200);
    expect(payRes.body.success).toBe(true);

    const booking = await Booking.findById(bookingId);
    expect(booking?.paymentStatus).toBe("paid");
  });

  it("should start the rental ride and transition status to active", async () => {
    const startRes = await request(app)
      .patch(`/api/bookings/${bookingId}/start`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        startLocation: {
          type: "Point",
          coordinates: [78.35, 17.44],
        },
      });

    expect(startRes.status).toBe(200);
    expect(startRes.body.success).toBe(true);
    expect(startRes.body.data.status).toBe("active");
  });

  it("should complete the rental ride and make the cycle available again", async () => {
    const endRes = await request(app)
      .patch(`/api/bookings/${bookingId}/end`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        endLocation: {
          type: "Point",
          coordinates: [78.36, 17.45],
        },
      });

    expect(endRes.status).toBe(200);
    expect(endRes.body.success).toBe(true);
    expect(endRes.body.data.status).toBe("completed");

    const cycle = await Cycle.findById(cycleId);
    expect(cycle?.status).toBe("available");
  });
});

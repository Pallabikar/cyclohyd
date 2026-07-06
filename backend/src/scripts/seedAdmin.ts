import { User } from "../models/User";
import { Vendor } from "../models/Vendor";
import { Cycle } from "../models/Cycle";
import { VendorLocation } from "../models/VendorLocation";
import { ServiceZone } from "../models/ServiceZone";
import { connectDB } from "../config/db";

const seedData = async () => {
  try {
    console.log("Starting database seeding process...");
    await connectDB();

    // 1. Clear existing database collections
    console.log("Clearing database collections...");
    await User.deleteMany({});
    await Vendor.deleteMany({});
    await Cycle.deleteMany({});
    await VendorLocation.deleteMany({});
    await ServiceZone.deleteMany({});

    // 2. Seed Hyderabad Service Zone
    console.log("Seeding Hyderabad Service Zone...");
    const hyderabadZone = new ServiceZone({
      name: "Hyderabad Operational Zone",
      zone: {
        type: "Polygon",
        coordinates: [
          [
            [78.2, 17.2], // Bottom-Left
            [78.2, 17.6], // Top-Left
            [78.7, 17.6], // Top-Right
            [78.7, 17.2], // Bottom-Right
            [78.2, 17.2], // Close polygon loop (first and last coordinate match)
          ],
        ],
      },
      isActive: true,
    });
    await hyderabadZone.save();

    // 3. Seed Admin Account
    console.log("Seeding Administrative Account...");
    const admin = new User({
      name: "CycloHyd Admin",
      email: "admin@cyclohyd.com",
      phone: "+919999999999",
      passwordHash: "Admin@123456", // save hook hashes it
      role: "admin",
      isVerified: true,
    });
    await admin.save();

    // 4. Seed Vendor 1: Gachibowli
    console.log("Seeding Vendor 1 (Gachibowli)...");
    const vendor1User = new User({
      name: "Gachibowli Vendor",
      email: "gachibowli@cyclohyd.com",
      phone: "+919876543211",
      passwordHash: "Vendor@12345",
      role: "vendor",
      isVerified: true,
    });
    await vendor1User.save();

    const vendor1 = new Vendor({
      user: vendor1User._id,
      businessName: "Gachibowli Active Hub",
      kycDocuments: {
        documentType: "aadhaar",
        documentUrl: "https://doc.url/gachibowli_aadhaar.pdf",
        verified: true,
      },
      approvalStatus: "approved",
      payoutDetails: {
        upiId: "gachibowli@upi",
      },
    });
    await vendor1.save();

    const vendor1Location = new VendorLocation({
      vendor: vendor1._id,
      location: {
        type: "Point",
        coordinates: [78.3489, 17.4401], // [longitude, latitude]
      },
      address: "Gachibowli DLF Road, Hyderabad",
      operatingHours: {
        open: "08:00",
        close: "20:00",
      },
    });
    await vendor1Location.save();

    // 5. Seed Vendor 2: Hitech City
    console.log("Seeding Vendor 2 (Hitech City)...");
    const vendor2User = new User({
      name: "Hitech City Vendor",
      email: "hitech@cyclohyd.com",
      phone: "+919876543212",
      passwordHash: "Vendor@12345",
      role: "vendor",
      isVerified: true,
    });
    await vendor2User.save();

    const vendor2 = new Vendor({
      user: vendor2User._id,
      businessName: "Hitech City e-Commute",
      kycDocuments: {
        documentType: "gstin",
        documentUrl: "https://doc.url/hitech_gstin.pdf",
        verified: true,
      },
      approvalStatus: "approved",
      payoutDetails: {
        upiId: "hitech@upi",
      },
    });
    await vendor2.save();

    const vendor2Location = new VendorLocation({
      vendor: vendor2._id,
      location: {
        type: "Point",
        coordinates: [78.3814, 17.4483],
      },
      address: "Hitech City Mindspace, Hyderabad",
      operatingHours: {
        open: "07:00",
        close: "21:00",
      },
    });
    await vendor2Location.save();

    // 6. Seed Vendor 3: Jubilee Hills
    console.log("Seeding Vendor 3 (Jubilee Hills)...");
    const vendor3User = new User({
      name: "Jubilee Hills Vendor",
      email: "jubilee@cyclohyd.com",
      phone: "+919876543213",
      passwordHash: "Vendor@12345",
      role: "vendor",
      isVerified: true,
    });
    await vendor3User.save();

    const vendor3 = new Vendor({
      user: vendor3User._id,
      businessName: "Jubilee Hills Rides",
      kycDocuments: {
        documentType: "pan",
        documentUrl: "https://doc.url/jubilee_pan.pdf",
        verified: true,
      },
      approvalStatus: "approved",
      payoutDetails: {
        upiId: "jubilee@upi",
      },
    });
    await vendor3.save();

    const vendor3Location = new VendorLocation({
      vendor: vendor3._id,
      location: {
        type: "Point",
        coordinates: [78.4002, 17.4317],
      },
      address: "Jubilee Hills Road No. 36, Hyderabad",
      operatingHours: {
        open: "09:00",
        close: "19:00",
      },
    });
    await vendor3Location.save();

    // 7. Seed Bicycles (Cycles) near Gachibowli / Hitech City / Jubilee Hills
    console.log("Seeding Cycles...");
    const cyclesData = [
      {
        vendor: vendor1._id,
        type: "standard",
        hourlyRate: 40,
        dailyRate: 200,
        status: "available",
        currentLocation: {
          type: "Point",
          coordinates: [78.3495, 17.441], // 100m from Gachibowli Vendor
        },
        photos: [
          "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=500&auto=format&fit=crop",
        ],
      },
      {
        vendor: vendor1._id,
        type: "geared",
        hourlyRate: 80,
        dailyRate: 400,
        status: "available",
        currentLocation: {
          type: "Point",
          coordinates: [78.348, 17.439], // 200m from Gachibowli Vendor
        },
        photos: [
          "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=500&auto=format&fit=crop",
        ],
      },
      {
        vendor: vendor2._id,
        type: "electric",
        hourlyRate: 200,
        dailyRate: 1000,
        status: "available",
        currentLocation: {
          type: "Point",
          coordinates: [78.382, 17.449], // 100m from Hitech City Vendor
        },
        photos: [
          "https://images.unsplash.com/photo-1571068316344-75bc76f77890?w=500&auto=format&fit=crop",
        ],
      },
      {
        vendor: vendor2._id,
        type: "standard",
        hourlyRate: 50,
        dailyRate: 250,
        status: "available",
        currentLocation: {
          type: "Point",
          coordinates: [78.38, 17.447], // 200m from Hitech City Vendor
        },
        photos: [
          "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?w=500&auto=format&fit=crop",
        ],
      },
      {
        vendor: vendor3._id,
        type: "geared",
        hourlyRate: 150,
        dailyRate: 750,
        status: "available",
        currentLocation: {
          type: "Point",
          coordinates: [78.401, 17.432], // 100m from Jubilee Hills Vendor
        },
        photos: [
          "https://images.unsplash.com/photo-1502744688674-c619d1586c9e?w=500&auto=format&fit=crop",
        ],
      },
    ];

    for (const cycleInfo of cyclesData) {
      const cycle = new Cycle(cycleInfo);
      await cycle.save();
    }

    console.log("=========================================");
    console.log("✅ Seeding process completed successfully!");
    console.log("   - 1 Admin user seeded");
    console.log("   - 3 Vendor accounts seeded");
    console.log("   - 3 Vendor physical locations seeded");
    console.log("   - 5 Available rental cycles seeded");
    console.log("   - 1 Hyderabad ServiceZone boundary seeded");
    console.log("=========================================");
    process.exit(0);
  } catch (error) {
    console.error(`❌ Seeding process failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
};

seedData();

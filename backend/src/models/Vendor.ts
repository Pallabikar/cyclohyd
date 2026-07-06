import { Schema, model, Document, Types } from "mongoose";

export interface IKycDocument {
  documentType: "aadhaar" | "pan" | "gstin" | "other";
  documentUrl: string;
  verified: boolean;
}

export interface IPayoutDetails {
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
}

export interface IVendor extends Document {
  user: Types.ObjectId;
  businessName: string;
  kycDocuments: IKycDocument;
  approvalStatus: "pending" | "approved" | "rejected";
  payoutDetails: IPayoutDetails;
  createdAt: Date;
  updatedAt: Date;
}

const VendorSchema = new Schema<IVendor>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      unique: true,
    },
    businessName: {
      type: String,
      required: [true, "Business name is required"],
      trim: true,
      minlength: [2, "Business name must be at least 2 characters long"],
    },
    kycDocuments: {
      documentType: {
        type: String,
        enum: {
          values: ["aadhaar", "pan", "gstin", "other"],
          message: "{VALUE} is not a valid KYC document type",
        },
        required: [true, "KYC document type is required"],
      },
      documentUrl: {
        type: String,
        required: [true, "KYC document URL is required"],
        trim: true,
      },
      verified: {
        type: Boolean,
        default: false,
      },
    },
    approvalStatus: {
      type: String,
      enum: {
        values: ["pending", "approved", "rejected"],
        message: "{VALUE} is not a valid approval status",
      },
      default: "pending",
    },
    payoutDetails: {
      bankName: {
        type: String,
        trim: true,
      },
      accountNumber: {
        type: String,
        trim: true,
      },
      ifscCode: {
        type: String,
        trim: true,
        match: [/^[A-Z]{4}0[A-Z0-9]{6}$/, "Please fill a valid IFSC code"],
      },
      upiId: {
        type: String,
        trim: true,
        match: [/^[\w.-]+@[\w.-]+$/, "Please fill a valid UPI ID"],
      },
    },
  },
  {
    timestamps: true,
  }
);

export const Vendor = model<IVendor>("Vendor", VendorSchema);

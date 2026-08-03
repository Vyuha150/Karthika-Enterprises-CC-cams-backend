const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: [
        "camera",
        "recorder",
        "system",
        "solution",
        "cable",
        "networking",
        "storage",
      ],
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    mrp: {
      type: Number,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    image: {
      type: String,
      required: true,
    },
    images: {
      type: [String],
      default: [],
    },
    category: {
      type: String,
    },
    brand: {
      type: String,
    },
    description: {
      type: String,
    },
    model: {
      type: String,
    },
    warranty: {
      type: String,
    },
    features: {
      type: [String],
      default: [],
    },
    specifications: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    pdfUrl: {
      type: String,
      default: "",
    },
    pdfFileName: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    sessionId: {
      type: String,
      required: false,
    },
    customer: {
      name: {
        type: String,
        required: [true, "Please add a name"],
        trim: true,
      },
      email: {
        type: String,
        required: [true, "Please add an email"],
        trim: true,
        lowercase: true,
      },
      phone: {
        type: String,
        required: [true, "Please add a phone number"],
        trim: true,
      },
      address: {
        type: String,
        required: [true, "Please add an address"],
        trim: true,
      },
      city: {
        type: String,
        required: [true, "Please add a city"],
        trim: true,
      },
      state: {
        type: String,
        required: [true, "Please add a state"],
        trim: true,
      },
      pincode: {
        type: String,
        required: [true, "Please add a pincode"],
        trim: true,
      },
      notes: {
        type: String,
        maxlength: [1000, "Notes cannot be more than 1000 characters"],
      },
    },
    items: [orderItemSchema],
    subtotal: {
      type: Number,
      required: true,
    },
    shipping: {
      type: Number,
      required: true,
    },
    total: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "contacted", "confirmed", "completed", "cancelled"],
        message: "Please select a valid status",
      },
      default: "pending",
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: function (v) {
          return v.length <= 10;
        },
        message: "A maximum of 10 tags are allowed per order",
      },
    },
    notes: {
      type: String,
      maxlength: [2000, "Notes cannot be more than 2000 characters"],
    },
  },
  {
    timestamps: true,
  }
);

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;
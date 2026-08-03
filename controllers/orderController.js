const Order = require("../models/Order");
const Counter = require("../models/Counter");
const Camera = require("../models/Camera");
const Recorder = require("../models/Recorder");
const System = require("../models/System");
const Solution = require("../models/Solution");
const Cable = require("../models/Cable");
const Networking = require("../models/Networking");
const Storage = require("../models/Storage");
const mongoose = require("mongoose");

const FREE_SHIPPING_THRESHOLD = 5000;
const SHIPPING_FEE = 100;

const PRODUCT_MODELS = [
  { model: Camera, type: "camera" },
  { model: Recorder, type: "recorder" },
  { model: System, type: "system" },
  { model: Solution, type: "solution" },
  { model: Cable, type: "cable" },
  { model: Networking, type: "networking" },
  { model: Storage, type: "storage" },
];

// Look up a product by its id across all product collections.
const resolveProduct = async (productId) => {
  for (const { model, type } of PRODUCT_MODELS) {
    try {
      const doc = await model.findById(productId);
      if (doc) return { product: doc, type };
    } catch {
      // Invalid ObjectId or cast error — try the next collection
    }
  }
  return null;
};

// Build a complete self-contained snapshot of the product for the order.
// The order copies all values so later admin edits/deletes never change
// the already-placed order details.
const snapshotItem = (item, product, type) => {
  const snapshot = { ...item };

  if (product) {
    snapshot.type = type;
    if (product.brand) snapshot.brand = product.brand;
    if (product.description) snapshot.description = product.description;
    if (product.model) snapshot.model = product.model;
    if (product.category) snapshot.category = product.category;
    if (product.warranty) snapshot.warranty = product.warranty;
    if (Array.isArray(product.features)) snapshot.features = product.features;
    if (product.specifications) snapshot.specifications = product.specifications;
    if (Array.isArray(product.images) && product.images.length > 0) {
      snapshot.images = product.images;
    }
    if (product.pdfUrl) snapshot.pdfUrl = product.pdfUrl;
    if (product.pdfFileName) snapshot.pdfFileName = product.pdfFileName;
  }

  return snapshot;
};

// Seed the counter to the highest existing order number so we never
// collide with orders that already exist.
const ensureCounterInitialized = async () => {
  const existing = await Counter.findOne({ key: "orderNumber" });
  if (existing) return;

  const orders = await Order.find().select("orderNumber");
  let max = 0;
  orders.forEach((order) => {
    const match = String(order.orderNumber).match(/KE\d{4}(\d+)$/);
    if (match) {
      max = Math.max(max, parseInt(match[1], 10));
    }
  });

  await Counter.findOneAndUpdate(
    { key: "orderNumber" },
    { $setOnInsert: { seq: max } },
    { upsert: true }
  );
};

// Generate an order number using an atomic counter so deleted orders never
// cause duplicate numbers.
const generateOrderNumber = async () => {
  const year = new Date().getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { key: "orderNumber" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `KE${year}${String(counter.seq).padStart(5, "0")}`;
};

// @desc    Get all orders
// @route   GET /api/orders
// @access  Private/Admin
exports.getOrders = async (req, res) => {
  try {
    const { status, search, tag } = req.query;

    let query = {};

    if (status) {
      query.status = status;
    }

    if (tag) {
      query.tags = { $in: [tag] };
    }

    if (search) {
      query.$or = [
        { orderNumber: { $regex: search, $options: "i" } },
        { "customer.name": { $regex: search, $options: "i" } },
        { "customer.phone": { $regex: search, $options: "i" } },
        { "customer.email": { $regex: search, $options: "i" } },
        { "customer.city": { $regex: search, $options: "i" } },
      ];
    }

    const orders = await Order.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    console.error("Error fetching orders:", error);
    res.status(500).json({
      success: false,
      error: "Server Error",
    });
  }
};

// @desc    Get current user's orders
// @route   GET /api/orders/my
// @access  Private
exports.getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.id }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    console.error("Error fetching my orders:", error);
    res.status(500).json({
      success: false,
      error: "Server Error",
    });
  }
};

// @desc    Get single order
// @route   GET /api/orders/:id
// @access  Private/Admin
exports.getOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid order ID format",
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        error: "Order not found",
      });
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Error fetching order:", error);
    res.status(500).json({
      success: false,
      error: "Server Error",
    });
  }
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Public
exports.createOrder = async (req, res) => {
  try {
    const { customer, items, sessionId, userId } = req.body;

    if (!customer || !customer.name || !customer.phone || !customer.address) {
      return res.status(400).json({
        success: false,
        error: "Please provide customer name, phone and address",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Order must contain at least one item",
      });
    }

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.price) * Number(item.quantity),
      0
    );
    const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = subtotal + shipping;

    await ensureCounterInitialized();
    const orderNumber = await generateOrderNumber();

    const enrichedItems = [];
    for (const item of items) {
      const resolved = await resolveProduct(item.productId);
      enrichedItems.push(
        snapshotItem(item, resolved ? resolved.product : null, resolved ? resolved.type : item.type)
      );
    }

    const order = await Order.create({
      orderNumber,
      customer: {
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
        notes: customer.notes || "",
      },
      items: enrichedItems,
      subtotal,
      shipping,
      total,
      sessionId,
      userId: userId || undefined,
      status: "pending",
    });

    res.status(201).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Error creating order:", error);
    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

// @desc    Update order (status / notes)
// @route   PUT /api/orders/:id
// @access  Private/Admin
exports.updateOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid order ID format",
      });
    }

    const order = await Order.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: "Order not found",
      });
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Error updating order:", error);
    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private/Admin
exports.deleteOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid order ID format",
      });
    }

    const order = await Order.findByIdAndDelete(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        error: "Order not found",
      });
    }

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (error) {
    console.error("Error deleting order:", error);
    res.status(500).json({
      success: false,
      error: "Server Error",
    });
  }
};
const express = require("express");
const router = express.Router();
const {
  getOrders,
  getMyOrders,
  getOrder,
  createOrder,
  updateOrder,
  deleteOrder,
} = require("../controllers/orderController");

const { protect, authorize } = require("../middleware/auth");

// Public route
router.post("/", createOrder);

// User routes
router.get("/my", protect, getMyOrders);

// Admin routes
router.get("/", protect, authorize("admin"), getOrders);
router.get("/:id", protect, authorize("admin"), getOrder);
router.put("/:id", protect, authorize("admin"), updateOrder);
router.delete("/:id", protect, authorize("admin"), deleteOrder);

module.exports = router;
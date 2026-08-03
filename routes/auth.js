const express = require("express");
const router = express.Router();
const passport = require("../config/passport");
const {
  register,
  login,
  logout,
  getMe,
  googleCallback,
} = require("../controllers/authController");
const { protect } = require("../middleware/auth");

// Public routes
router.post("/register", register);
router.post("/login", login);

// Google OAuth
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);
router.get("/google/callback", (req, res, next) => {
  passport.authenticate("google", { session: false })(req, res, next);
}, googleCallback);

// Protected routes
router.get("/me", protect, getMe);
router.post("/logout", protect, logout);

module.exports = router;

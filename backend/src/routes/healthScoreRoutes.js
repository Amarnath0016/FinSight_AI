const express = require("express");
const {
  getHealthScore,
  getHealthScoreHistory,
} = require("../controllers/healthScoreController");
const { protect } = require("../middleware/auth.middleware");

const router = express.Router();

router.use(protect);

router.get("/", getHealthScore);
router.get("/history", getHealthScoreHistory);

module.exports = router;

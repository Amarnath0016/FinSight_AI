const express = require("express");
const { protect } = require("../middleware/auth.middleware");
const {
  classifyUserRisk,
  getLatestUserRisk,
  getRiskModelDiagnostics,
} = require("../controllers/mlController");

const router = express.Router();

// All routes are strictly protected by JWT authentication
router.use(protect);

router.post("/risk", classifyUserRisk);
router.get("/risk", getLatestUserRisk);
router.get("/risk/model-info", getRiskModelDiagnostics);

module.exports = router;

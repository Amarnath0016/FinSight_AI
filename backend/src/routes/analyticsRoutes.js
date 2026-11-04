const express = require("express");
const {
  getUserSegmentation,
  getClusterPca,
  getSubscriptions,
  getBudgetPacing,
  getMonthlyAnalytics,
  getCategoriesAnalytics,
  getTopMerchantsAnalytics,
} = require("../controllers/analyticsController");
const { protect } = require("../middleware/auth.middleware");

const router = express.Router();

router.use(protect);

router.get("/segmentation", getUserSegmentation);
router.get("/cluster-pca", getClusterPca);
router.get("/subscriptions", getSubscriptions);
router.get("/budget-pacing", getBudgetPacing);
router.get("/monthly", getMonthlyAnalytics);
router.get("/categories", getCategoriesAnalytics);
router.get("/top-merchants", getTopMerchantsAnalytics);

module.exports = router;

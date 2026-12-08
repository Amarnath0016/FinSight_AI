const express = require("express");
const { protect } = require("../middleware/auth.middleware");
const { getMonthlyPdfReport } = require("../controllers/reportController");

const router = express.Router();

router.use(protect);

router.get("/monthly", getMonthlyPdfReport);

module.exports = router;

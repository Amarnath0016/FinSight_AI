const express = require("express");
const { protect } = require("../middleware/auth.middleware");
const { loadDemoData, clearDemoData } = require("../controllers/demoController");

const router = express.Router();

router.use(protect);

router.post("/load", loadDemoData);
router.delete("/", clearDemoData);

module.exports = router;

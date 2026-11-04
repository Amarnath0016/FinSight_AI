const express = require("express");
const {
  getTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
} = require("../controllers/transactionController");
const { protect } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate.middleware");
const { transactionSchema } = require("../validators/transaction.validator");

const router = express.Router();

// Enforce authentication on all transaction endpoints
router.use(protect);

router.get("/", getTransactions);
router.post("/", validate(transactionSchema), addTransaction);
router.put("/:id", validate(transactionSchema), updateTransaction);
router.delete("/:id", deleteTransaction);

module.exports = router;

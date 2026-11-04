/**
 * FinSight AI Output Verification & Hallucination Defense Service
 * Ensures all monetary numbers and figures in LLM outputs exist in the verified user context.
 */

// Permitted educational constants, framework numbers, and standard benchmarks
const PERMITTED_EDUCATIONAL_NUMBERS = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 18, 20, 24, 25, 30, 36, 40, 42, 48, 50,
  60, 70, 72, 80, 85, 90, 100, 110, 2024, 2025, 2026, 2027, 2028
]);

/**
 * Recursively extracts all numeric values from context object
 */
function extractNumbersFromContext(context) {
  const numbers = new Set();

  function traverse(val) {
    if (val === null || val === undefined) return;
    if (typeof val === "number" && Number.isFinite(val)) {
      numbers.add(Math.round(val));
      numbers.add(Number(val.toFixed(1)));
      numbers.add(Number(val.toFixed(2)));
      return;
    }
    if (typeof val === "string") {
      // Find numbers inside strings like "₹18,000" or "51%"
      const matches = val.replace(/,/g, "").match(/\d+(\.\d+)?/g);
      if (matches) {
        for (const m of matches) {
          const num = Number(m);
          if (Number.isFinite(num)) {
            numbers.add(Math.round(num));
            numbers.add(Number(num.toFixed(1)));
            numbers.add(Number(num.toFixed(2)));
          }
        }
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) traverse(item);
      return;
    }
    if (typeof val === "object") {
      for (const key of Object.keys(val)) traverse(val[key]);
    }
  }

  traverse(context);
  return numbers;
}

/**
 * Extracts candidate numeric tokens from an answer text, ignoring markdown list numbers.
 */
function extractNumbersFromText(text = "") {
  const tokens = [];
  const lines = text.split("\n");

  for (const line of lines) {
    // Strip leading markdown list numbering like "1. ", "2. "
    const cleanedLine = line.replace(/^\s*\d+\.\s+/, "");

    // Match numbers, currencies, percentages (e.g. ₹50,000, 25.5%, 1500)
    const matches = cleanedLine.replace(/,/g, "").match(/\b\d+(\.\d+)?\b/g);
    if (matches) {
      for (const m of matches) {
        const num = Number(m);
        if (Number.isFinite(num)) {
          tokens.push(num);
        }
      }
    }
  }

  return tokens;
}

/**
 * Verifies that all numbers present in the LLM answer exist in the context or educational constants.
 * If ungrounded numbers are found, flags them and provides a sanitized text or failure signal.
 *
 * @param {string} answerText
 * @param {object} context
 * @returns {object} { isGrounded, ungroundedNumbers, sanitizedText }
 */
function verifyOutputGrounded(answerText = "", context = {}) {
  if (!answerText || typeof answerText !== "string") {
    return { isGrounded: true, ungroundedNumbers: [], sanitizedText: "" };
  }

  const contextNumbers = extractNumbersFromContext(context);
  const textNumbers = extractNumbersFromText(answerText);
  const ungroundedNumbers = [];

  for (const num of textNumbers) {
    const rounded = Math.round(num);

    // Check if in educational constants
    if (PERMITTED_EDUCATIONAL_NUMBERS.has(rounded) || PERMITTED_EDUCATIONAL_NUMBERS.has(num)) {
      continue;
    }

    // Check if directly in context numbers (with ±1 tolerance for rounding differences)
    let found = false;
    for (const cNum of contextNumbers) {
      if (Math.abs(cNum - num) <= 1 || Math.abs(cNum - rounded) <= 1) {
        found = true;
        break;
      }
    }

    if (!found) {
      ungroundedNumbers.push(num);
    }
  }

  const isGrounded = ungroundedNumbers.length === 0;

  // If ungrounded numbers are detected, sanitize by stripping sentences that contain them
  let sanitizedText = answerText;
  if (!isGrounded) {
    const sentences = answerText.split(/(?<=[.!?])\s+/);
    const retainedSentences = sentences.filter((sentence) => {
      const sentenceNumbers = extractNumbersFromText(sentence);
      return !sentenceNumbers.some((n) => ungroundedNumbers.includes(n));
    });
    sanitizedText = retainedSentences.join(" ");
  }

  return {
    isGrounded,
    ungroundedNumbers,
    sanitizedText,
  };
}

module.exports = {
  PERMITTED_EDUCATIONAL_NUMBERS,
  extractNumbersFromContext,
  extractNumbersFromText,
  verifyOutputGrounded,
};

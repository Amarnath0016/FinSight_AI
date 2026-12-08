# FinSight AI: Test CSVs aur Expected Results

Ye saare numbers aapke **asli project code** (`csv.service.js`, `featureEngineering.service.js`, `healthScore.service.js`, `anomaly_detection.py`) ko in files par chalakar nikale gaye hain. Agar aapke app me result inse alag aaye, to wahan kuch gadbad hai.

## Summary table

| File | Rows | Valid | Invalid | Income | Expense | Debt | Savings % | DTI % | Months | Health Score |
|---|---|---|---|---|---|---|---|---|---|---|
| 01_clean_baseline.csv | 42 | 42 | 0 | 225,000 | 93,129.00 | 0 | 58.6 | 0 | 3 | **97 (Excellent)** |
| 02_high_saver_8months.csv | 112 | 112 | 0 | 960,000 | 254,105.00 | 0 | 73.5 | 0 | 8 | **100 (Excellent)** |
| 03_debt_stressed.csv | 51 | 51 | 0 | 150,000 | 82,780.00 | 88,500 | -14.2 | 59 | 3 | **25 (At Risk)** |
| 04_anomalies_spikes.csv | 45 | 45 | 0 | 270,000 | 246,137.00 | 0 | 8.8 | 0 | 3 | **52 (Fair)** |
| 05_subscriptions_price_creep.csv | 68 | 68 | 0 | 280,000 | 127,174.00 | 0 | 54.6 | 0 | 4 | **97 (Excellent)** |
| 06_invalid_rows_mixed.csv | 13 | 7 | 6 | 65,000 | 19,650.00 | 0 | 69.8 | 0 | 2 | **84 (Excellent)** |
| 07_duplicates.csv | 9 | 5 | 4 | 60,000 | 13,601.00 | 0 | 77.3 | 0 | 1 | **100 (Excellent)** |
| 08_header_and_format_variants.csv | 8 | 8 | 0 | 81,000 | 20,176.25 | 16,500 | 54.7 | 20.4 | 1 | **79 (Good)** |
| 09_small_dataset_under30.csv | 14 | 14 | 0 | 55,000 | 50,659.00 | 0 | 7.9 | 0 | 1 | **52 (Fair)** |
| 10_volatile_overspender.csv | 56 | 56 | 0 | 304,000 | 420,998.00 | 40,000 | -51.6 | 13.2 | 8 | **31 (At Risk)** |

## File-by-file

### 01_clean_baseline.csv
- **Kya test karta hai:** Healthy saver, 3 months, sab rows valid. Baseline sanity check.
- **Expected:** IsolationForest (>=30 rows). Clean data me bhi ~3 rows flag hoti hain (contamination=6%), House Rent flag hona expected hai.
- **Health components:** savings:30/30, debt:25/25, emergencyFund:17/20, volatility:15/15, spendingBalance:10/10
- Emergency fund: 4.6 months, expense volatility CV: 0.5%

### 02_high_saver_8months.csv
- **Kya test karta hai:** 8 months, low volatility, zero debt. Forecast ke liye (Holt-Winters ko >=6 months chahiye).
- **Expected:** Forecast tab me 3 months ka forecast aana chahiye, Holt-Winters model use hona chahiye.
- **Health components:** savings:30/30, debt:25/25, emergencyFund:20/20, volatility:15/15, spendingBalance:10/10
- Emergency fund: 24 months, expense volatility CV: 2.4%

### 03_debt_stressed.csv
- **Kya test karta hai:** EMI/loan/debt types (emi, loan -> debt me map hote hain). Negative savings + DTI 59%.
- **Expected:** Risk classifier: High Risk. Health score 'At Risk'.
- **Health components:** savings:0/30, debt:2/25, emergencyFund:0/20, volatility:15/15, spendingBalance:8/10
- Emergency fund: 0 months, expense volatility CV: 1.7%

### 04_anomalies_spikes.csv
- **Kya test karta hai:** 3 planted spikes: Gadget Rs68,000, Dining Party Rs32,000, Unknown Transfer Rs45,000.
- **Expected:** ML anomalies: exactly yehi 3 flag honi chahiye (verified, scores 81-85).
- **Health components:** savings:10/30, debt:25/25, emergencyFund:3/20, volatility:12/15, spendingBalance:2/10
- Emergency fund: 0.6 months, expense volatility CV: 17.4%

### 05_subscriptions_price_creep.csv
- **Kya test karta hai:** Netflix Rs499 -> Rs649 (+30.1%), Spotify Rs119, Cult.fit Rs1500, 4 months.
- **Expected:** Netflix price increase +30.1% dikhna chahiye. NOTE: detector rent/groceries ko bhi subscription bata deta hai (neeche 'Findings').
- **Health components:** savings:30/30, debt:25/25, emergencyFund:17/20, volatility:15/15, spendingBalance:10/10
- Emergency fund: 5.3 months, expense volatility CV: 4.1%

### 06_invalid_rows_mixed.csv
- **Kya test karta hai:** 13 rows, 6 invalid. Rows: 5 (negative), 6 (zero), 7 (type 'gift'), 8 (date 32/13/2026), 10 (amount 'abc'), 11 (title >150 chars).
- **Expected:** Preview me valid=7, invalid=6. Row 4 (empty title) merchant se title le leta hai (by design). Row 9 (2026-02-30) ko invalid hona chahiye tha, lekin valid ho jata hai: Findings #1 dekho.
- **Health components:** savings:30/30, debt:25/25, emergencyFund:17/20, volatility:2/15, spendingBalance:10/10
- Emergency fund: 4.9 months, expense volatility CV: 89.8%

### 07_duplicates.csv
- **Kya test karta hai:** In-file duplicates: exact copies, case-different copy ('weekend trip' / 'TRAVEL'), aur near-duplicate (amount 4001 = valid).
- **Expected:** valid=5, duplicates=4 (rows 6,7,8,9). Row 10 (4001) valid rehni chahiye. Dobara upload (commit) karne par existing duplicates skip honi chahiye.
- **Health components:** savings:30/30, debt:25/25, emergencyFund:20/20, volatility:15/15, spendingBalance:10/10
- Emergency fund: 8.3 months, expense volatility CV: 0%

### 08_header_and_format_variants.csv
- **Kya test karta hai:** Alag headers (Transaction Date, Description, Payee, Sum, Transaction Type, Tag), DD/MM/YYYY aur DD-MM-YYYY dates, Rs symbol aur commas, EMI/repayment types.
- **Expected:** Sab 8 rows valid. EMI aur repayment -> debt. Amounts: Rs72,000 -> 72000.
- **Health components:** savings:30/30, debt:18/25, emergencyFund:6/20, volatility:15/15, spendingBalance:10/10
- Emergency fund: 1.2 months, expense volatility CV: 0%

### 09_small_dataset_under30.csv
- **Kya test karta hai:** Sirf 14 rows, 1 month. Fallback path test (<30 rows).
- **Expected:** Method 'ZScore/IQR'. Sirf 'Birthday Party Catering' Rs18,000 flag honi chahiye (score ~86.7). Volatility 'Baseline' (1 month).
- **Health components:** savings:10/30, debt:25/25, emergencyFund:0/20, volatility:15/15, spendingBalance:2/10
- Emergency fund: 0.1 months, expense volatility CV: 0%

### 10_volatile_overspender.csv
- **Kya test karta hai:** 8 months, income Rs38k, kharcha income se zyada aur bahut upar-neeche, credit card EMI.
- **Expected:** Health score 'At Risk', savings negative, spending balance 0/10, volatility CV ~33.5%.
- **Health components:** savings:0/30, debt:22/25, emergencyFund:0/20, volatility:9/15, spendingBalance:0/10
- Emergency fund: 0 months, expense volatility CV: 33.5%

## Findings (bugs / weak spots jo testing me mile)

1. **Impossible date accept ho jati hai.** `2026-02-30` ko `csv.service.js` invalid nahi karta, balki chupchap `2026-03-02` bana deta hai (`normalizeDate` regex fail hone ke baad lenient `new Date()` par gir jata hai). Jabki `31/04/2026` sahi se reject hota hai, aur `transaction.validator.js` bhi Feb 30 reject karta hai. File 06 me iska asar dikhta hai: ek extra month 'March' ban jata hai aur volatility CV 89.8% ho jata hai. **Fix:** `DATE_REGEX` match hone par agar round-trip fail ho to seedha `return null` karo.
2. **Subscription detector bahut zyada false positives deta hai.** File 05 me asli subscriptions sirf 3 hain (Netflix, Spotify, Gym), lekin detector 16 batata hai (Rent, Electricity, Groceries, Fuel...) kyunki wo koi bhi monthly repeat hone wali expense ko subscription maan leta hai. Netflix +30.1% price creep sahi pakda gaya.
3. **Anomaly detection clean data me bhi flag karta hai.** `contamination=0.06` ka matlab hai ki >=30 rows par hamesha ~6% rows flag hongi. File 01 (bilkul normal) me 3 rows flag hoti hain, jisme House Rent bhi hai (ek fixed, expected expense).
4. **Empty title + merchant present** to title merchant se bhar jata hai (file 06 row 4). Ye design hai, bug nahi, bas jaan lo.

## Kaise test karein

1. App me login karo, Upload page kholo.
2. Ek file choose karo, **Preview** dabao. Valid/invalid/duplicate counts upar ki table se match karo.
3. **Commit** karo, phir Dashboard, Health Score, Risk & Anomalies, Forecast tabs dekho.
4. Har nayi file se pehle purana data delete karo (ya naya user banao), warna totals mix ho jayenge.
5. Dobara wahi file upload karo: sab rows 'existing duplicate' dikhni chahiye aur commit me skipped aana chahiye.
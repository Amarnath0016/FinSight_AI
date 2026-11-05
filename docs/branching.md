# FinSight AI — Git Branching & Collaboration Workflow
**Standard:** GitFlow-Inspired Trunk-Based Engineering Model  
**CI/CD Integration:** Automated GitHub Actions Validation on Pull Requests  
**Version Strategy:** Semantic Versioning (`vMAJOR.MINOR.PATCH`)

---

## 1. Branch Hierarchy & Roles

```mermaid
gitGraph
    commit id: "v1.0.0 (Release)" tag: "v1.0.0"
    branch develop
    checkout develop
    commit id: "Initialize develop"
    branch feature/ml-risk
    checkout feature/ml-risk
    commit id: "feat: add risk classifier"
    commit id: "test: add risk unit tests"
    checkout develop
    merge feature/ml-risk id: "Merge PR #14"
    branch feature/refresh-token
    checkout feature/refresh-token
    commit id: "feat: httpOnly cookie refresh"
    commit id: "test: verify token rotation"
    checkout develop
    merge feature/refresh-token id: "Merge PR #15"
    checkout main
    merge develop id: "Release v1.1.0" tag: "v1.1.0"
```

| Branch Name | Protection Level | Purpose | Deployment Target |
|---|---|---|---|
| **`main`** | **Strictly Protected** (Requires passing CI) | Stable, production-ready code. Direct pushes are disabled. Every commit is tagged with a release version. | Production (Vercel, Railway/Render) |
| **`develop`** | **Protected** (Requires passing CI) | Integration branch where tested feature branches converge. Staging verification occurs here. | Staging / Preview |
| **`feature/*`** | Temporary / Working | Isolated development of new capabilities (e.g., `feature/what-if-ml-integration`). | Local Environment |
| **`fix/*`** | Temporary / Working | Non-urgent defect remediation branched from `develop` (e.g., `fix/error-banner-null-guard`). | Local Environment |
| **`hotfix/*`** | Temporary / Critical | Urgent production defect remediation branched directly from `main` and merged back to both `main` and `develop`. | Production Patch |

---

## 2. Branch Naming Conventions

All branch names must be lowercase, use hyphens as word separators, and carry a descriptive category prefix:

```bash
# Correct Branch Names:
feature/what-if-simulator
feature/grounded-copilot-rag
fix/error-banner-message-resolution
test/supertest-user-isolation
docs/add-architectural-diagrams
refactor/ml-service-fastapi-gateway
perf/compound-indexes-transactions

# Incorrect Branch Names (Avoid):
my-feature
update
fix_bug
amarnath-changes
```

---

## 3. Conventional Commit Standards

FinSight AI adheres to the **Conventional Commits 1.0.0** specification. Every commit message must begin with a standardized type prefix:

| Type | Purpose | Example |
|---|---|---|
| **`feat:`** | A new feature or capability | `feat(ml): integrate logistic regression risk classifier` |
| **`fix:`** | A bug fix | `fix(frontend): guard ErrorBanner against falsy empty string` |
| **`test:`** | Adding or refactoring automated tests | `test(backend): add Supertest IDOR cross-user isolation tests` |
| **`docs:`** | Documentation additions or updates | `docs(viva): add 40 comprehensive defense questions and answers` |
| **`refactor:`** | Code refactoring without behavior change | `refactor(auth): migrate refresh token handling to httpOnly cookie` |
| **`perf:`** | Performance optimizations | `perf(mongo): add compound index for date-sorted user transactions` |
| **`chore:`** | Maintenance, package updates, or tooling | `chore(deps): pin requirements.txt versions in ml-service` |

### Commit Structure Example:
```text
feat(simulation): integrate real-time ML risk assessment with offline fallback

- Calls /ml/risk endpoint with simulated feature vector
- Compares baseline vs simulated risk tiers
- Automatically falls back to rule-based heuristics if ML service times out
- Guarantees zero database writes during calculation
- Adds unit tests proving immutability
```

---

## 4. Pull Request (PR) & Code Review Lifecycle

```mermaid
flowchart TD
    A["1. Create Local Branch<br/>git checkout -b feature/xyz"] --> B["2. Develop & Commit<br/>Following Conventional Commits"]
    B --> C["3. Run Local Test Suites<br/>npm test & pytest (196 Passing)"]
    C --> D["4. Push to Remote & Open PR<br/>Target: develop"]
    D --> E{"5. GitHub Actions CI<br/>• Backend Unit & Supertest<br/>• Frontend Lint & Vitest<br/>• ML Pytest<br/>• Docker Compose Build"}
    E -->|Fails| B
    E -->|All 4 Jobs Pass| F["6. Code Review & Approval"]
    F --> G["7. Squash and Merge<br/>into develop"]
    G --> H["8. Delete Remote Feature Branch"]
```

### Pre-PR Developer Checklist:
Before opening a pull request, every engineer must verify locally:
```bash
# 1. Backend tests & Supertest integration (100 tests)
cd backend && npm test && npm run test:api

# 2. Frontend tests & production build (55 tests)
cd ../frontend && npm test && npm run lint && npm run build

# 3. Python ML microservice tests (41 tests)
cd ../ml-service && pytest tests

# 4. Secrets audit (Confirm zero secrets or .env files are staged)
git status
```

---

## 5. Security & Secret Hygiene Rules

1. **Never Commit Secrets:** `.env`, `.env.local`, `.pem` certificates, and production database URIs are permanently blocked in `.gitignore`.
2. **Rotate Leaked Credentials Immediately:** If a secret is inadvertently committed:
   - Invalidate and rotate the API key or database password immediately in the cloud provider console.
   - Purge the commit history using `git-filter-repo` or `git filter-branch`.
3. **Environment Templates:** Always reflect new configuration keys in `.env.example` with dummy placeholder values (`<your-key-here>`).

---

## 6. Release Management & Version Tagging

When features consolidated in `develop` are validated for production release:
1. Merge `develop` into `main` via an approved Release Pull Request.
2. Tag the release commit with standard Semantic Versioning:
   ```bash
   git checkout main
   git pull origin main
   git tag -a v1.1.0 -m "Release v1.1.0: Full ML Risk Integration, OpenAPI 3.0, and 196 Automated Tests"
   git push origin v1.1.0
   ```
3. GitHub Actions triggers the automated deployment pipeline to live hosting platforms.

---

*FinSight AI — Git Workflow Documentation.*

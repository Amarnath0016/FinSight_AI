import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import app from "../src/app.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const openapiPath = path.join(__dirname, "../../docs/openapi.yaml");

function loadOpenApiSpec() {
  assert.ok(fs.existsSync(openapiPath), "docs/openapi.yaml must exist on disk");
  const content = fs.readFileSync(openapiPath, "utf8");
  const doc = YAML.parse(content);
  assert.ok(doc, "docs/openapi.yaml must parse as valid YAML");
  return doc;
}

function extractExpressRoutes(expressApp) {
  const prefixes = [
    "/api/health",
    "/api/health-score",
    "/api/auth",
    "/api/transactions",
    "/api/upload",
    "/api/analytics",
    "/api/copilot",
    "/api/simulate",
    "/api/scenarios",
    "/api/budgets",
    "/api/ml",
    "/api/goals",
    "/api/demo",
    "/api/reports",
  ];

  const routes = [];

  expressApp.router.stack.forEach((layer) => {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).map((m) => m.toLowerCase());
      methods.forEach((m) => routes.push({ method: m, path: layer.route.path }));
    } else if (layer.name === "router" && layer.handle && layer.handle.stack) {
      const prefix = prefixes.find((p) => layer.matchers && layer.matchers[0] && layer.matchers[0](p));
      if (prefix) {
        layer.handle.stack.forEach((innerLayer) => {
          if (innerLayer.route) {
            const methods = Object.keys(innerLayer.route.methods).map((m) => m.toLowerCase());
            const subPath = innerLayer.route.path === "/" ? "" : innerLayer.route.path;
            const fullPath = (prefix + subPath).replace(/\/+/g, "/");
            const normalizedPath = fullPath.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
            methods.forEach((m) => routes.push({ method: m, path: normalizedPath }));
          }
        });
      }
    }
  });

  return routes;
}

test("OpenAPI Specification: Schema Structure & Metadata", () => {
  const spec = loadOpenApiSpec();

  assert.equal(spec.openapi, "3.0.3");
  assert.ok(spec.info?.title);
  assert.ok(spec.info?.version);
  assert.ok(Array.isArray(spec.servers) && spec.servers.length > 0);
  assert.ok(spec.paths && typeof spec.paths === "object");
  assert.ok(spec.components?.securitySchemes?.BearerAuth);
});

test("OpenAPI Coverage: Every Express route is documented in openapi.yaml", () => {
  const spec = loadOpenApiSpec();
  const expressRoutes = extractExpressRoutes(app);

  assert.ok(expressRoutes.length >= 35, `Expected at least 35 registered routes, found ${expressRoutes.length}`);

  const missingRoutes = [];

  for (const r of expressRoutes) {
    const pathItem = spec.paths[r.path];
    if (!pathItem) {
      missingRoutes.push(`MISSING PATH: [${r.method.toUpperCase()}] ${r.path}`);
      continue;
    }

    const operation = pathItem[r.method];
    if (!operation) {
      missingRoutes.push(`MISSING METHOD: [${r.method.toUpperCase()}] ${r.path}`);
      continue;
    }

    // Verify operations have required documentation fields
    assert.ok(
      operation.summary,
      `Operation [${r.method.toUpperCase()}] ${r.path} must have a summary`
    );
    assert.ok(
      operation.responses,
      `Operation [${r.method.toUpperCase()}] ${r.path} must define responses`
    );
    assert.ok(
      Array.isArray(operation.tags) && operation.tags.length > 0,
      `Operation [${r.method.toUpperCase()}] ${r.path} must specify at least one tag`
    );
  }

  assert.deepEqual(
    missingRoutes,
    [],
    `The following Express routes are not documented in docs/openapi.yaml:\n${missingRoutes.join("\n")}`
  );
});

test("OpenAPI Coverage: Fails proactively when a route is missing from specification", () => {
  const spec = loadOpenApiSpec();
  const expressRoutes = [
    ...extractExpressRoutes(app),
    { method: "get", path: "/api/undocumented/fantasy-route" },
  ];

  const missing = [];
  for (const r of expressRoutes) {
    const pathItem = spec.paths[r.path];
    if (!pathItem || !pathItem[r.method]) {
      missing.push(`[${r.method.toUpperCase()}] ${r.path}`);
    }
  }

  assert.equal(missing.length, 1);
  assert.equal(missing[0], "[GET] /api/undocumented/fantasy-route");
});

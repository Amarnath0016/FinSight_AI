.PHONY: train-ml test-ml test-backend test-frontend test-all dev

train-ml:
	$(MAKE) -C ml-service train-all

test-ml:
	$(MAKE) -C ml-service test

test-backend:
	cd backend && npm test

test-frontend:
	cd frontend && npm test

test-all: test-backend test-frontend test-ml

dev:
	@echo "To run all services locally:"
	@echo "1. (Terminal 1) cd ml-service && uvicorn app.main:app --reload --port 8000"
	@echo "2. (Terminal 2) cd backend && npm run dev"
	@echo "3. (Terminal 3) cd frontend && npm run dev"

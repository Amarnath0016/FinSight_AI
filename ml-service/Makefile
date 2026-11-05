.PHONY: train-all train-segmentation train-risk train-forecast test install install-dev clean

PYTHON ?= $(shell which python3)
VENV_PYTHON = $(shell if [ -f .venv/bin/python3 ]; then echo .venv/bin/python3; else echo $(PYTHON); fi)
VENV_PYTEST = $(shell if [ -f .venv/bin/pytest ]; then echo .venv/bin/pytest; else echo pytest; fi)

train-all:
	@chmod +x scripts/train_all.sh
	@./scripts/train_all.sh

train-segmentation:
	PYTHONPATH=. $(VENV_PYTHON) -m app.train_segmentation

train-risk:
	PYTHONPATH=. $(VENV_PYTHON) -m app.risk_classifier

train-forecast:
	PYTHONPATH=. $(VENV_PYTHON) -m app.forecasting

test:
	PYTHONPATH=. $(VENV_PYTEST) tests/

install:
	$(VENV_PYTHON) -m pip install -r requirements.txt

install-dev:
	$(VENV_PYTHON) -m pip install -r requirements-dev.txt

clean:
	find . -type d -name "__pycache__" -exec rm -rf {} +
	find . -type d -name ".pytest_cache" -exec rm -rf {} +

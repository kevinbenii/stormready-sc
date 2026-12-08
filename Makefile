PY ?= python3

.PHONY: all data db model web test fetch-official clean

all: data db model web           ## full pipeline: raw -> features -> SQLite -> model -> dashboard JSON

data:                            ## parse HURDAT2, compute county exposure features
	$(PY) -m stormready.build
db:                              ## load everything into data/stormready.db
	$(PY) -m stormready.db
model:                           ## train + evaluate, write reports/metrics.json and risk_scores table
	$(PY) -m stormready.train
	$(PY) -m stormready.backtest
web:                             ## export static JSON for the React app
	$(PY) -m stormready.export_web
test:
	$(PY) -m pytest -q
	cd web && npm test
fetch-official:                  ## refresh raw data from NOAA / FEMA / Census directly (needs open internet)
	$(PY) scripts/fetch_official.py
clean:
	rm -rf data/processed data/stormready.db reports web/public/data web/dist

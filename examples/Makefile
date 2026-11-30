# Examples — Rigframe used as a library, the way a project of your own uses it.
#
# Each example imports `brepjs-rigframe` by name, which resolves to the built
# package (../dist), so build it first: `make build` at the root, which
# `make examples` there does for you. Targets act on every example model, or on
# one with MODEL=<dir>/<name> (e.g. `make verify MODEL=custom-deck/deck-0`).
# An example with a Makefile of its own (radio-go-box) drives its own models.

ROOT    := ..
MODELS  := $(patsubst %.brep.ts,%,$(wildcard */*.brep.ts))
MODEL   ?=
SELECT  := $(or $(MODEL),$(MODELS))
OUT     := $(ROOT)/out/examples
BREP    := NODE_OPTIONS=--no-deprecation npx brep

.DEFAULT_GOAL := help

## help: list the targets and example models
help:
	@echo "examples — make targets:"
	@echo
	@sed -n 's/^## //p' $(MAKEFILE_LIST) | awk -F': ' '{printf "  \033[1m%-8s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "models: $(MODELS)"
	@echo

$(ROOT)/dist/index.js: $(wildcard $(ROOT)/src/*.ts)
	$(MAKE) -C $(ROOT) build

## verify: check each example model is valid and matches its declared dimensions
verify: $(ROOT)/dist/index.js
	@set -e; for m in $(SELECT); do \
		mkdir -p $(OUT)/$$m; \
		$(BREP) verify $$m.brep.ts --check --json $(OUT)/$$m/report.json > /dev/null \
			&& echo "  ok    $$m" || { echo "  FAIL  $$m (see $(OUT)/$$m/report.json)"; exit 1; }; \
	done

## render: render each example's previews into <example>/media/
render: $(ROOT)/dist/index.js
	cd $(ROOT) && node --import ./scripts/ts-hooks.mjs scripts/render.mjs $(addprefix examples/,$(addsuffix .brep.ts,$(SELECT)))

## test: run the examples' own tests, against the built package
test: $(ROOT)/dist/index.js
	cd $(ROOT) && node --import ./scripts/ts-hooks.mjs --test $(addprefix examples/,$(wildcard */*.test.ts))

## bom: print the radio go box's bill of materials
bom: $(ROOT)/dist/index.js
	@cd $(ROOT) && node --import ./scripts/ts-hooks.mjs examples/radio-go-box/bom.ts

## export: write each example model as STEP + STL into out/examples/<model>/
export: $(ROOT)/dist/index.js
	@set -e; for m in $(SELECT); do \
		mkdir -p $(OUT)/$$m; \
		$(BREP) export $$m.brep.ts --step --stl --out $(OUT)/$$m; \
	done

.PHONY: help verify render test bom export

# rigframe — Rigframe for brepjs: a parametric frame library for
# 3D-printed enclosures.
#
# The library is src/; models/<name>.brep.ts are its stock parts and showcase
# views, which the brep CLI verifies and renders; web/ is the configurator. Model
# targets act on every model, or on one with MODEL=<name> (e.g. `make verify
# MODEL=plate`). Requires Node 24+ (`brew install node`).

MODELS  := $(patsubst models/%.brep.ts,%,$(wildcard models/*.brep.ts))
MODEL   ?=
SELECT  := $(or $(MODEL),$(MODELS))
OUT     := out
MEDIA   := media
# The brep CLI's own loader warns on Node 26; nothing for us to act on.
BREP    := NODE_OPTIONS=--no-deprecation npx brep
NODE    := node --import ./scripts/ts-hooks.mjs
# `make test K=split` runs only the tests whose name contains "split".
K       ?=
TEST    := $(NODE) --test $(if $(K),--test-name-pattern="$(K)")
# `make bom SET="levels=2 postFastening=through"`, or CONFIG=frame.json.
SET     ?=
CONFIG  ?=
# `make hero FRAMES=8 PICTURE=hero` draws one picture, averaging fewer frames, for a quick draft.
FRAMES  ?= 64
PICTURE ?=
FRAME   := $(if $(CONFIG),--config $(CONFIG)) $(foreach s,$(SET),--set $(s))

.DEFAULT_GOAL := help

## help: list the available targets and models
help:
	@echo "rigframe — make targets:"
	@echo
	@sed -n 's/^## //p' $(MAKEFILE_LIST) | awk -F': ' '{printf "  \033[1m%-14s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "models: $(MODELS)"
	@echo

## install: install the toolchain (brepjs + OCCT kernel + brep CLI)
install: node_modules

node_modules: package.json
	npm install
	@touch node_modules

## build: compile the library into dist/, as it is published
build: node_modules
	npx tsc -p tsconfig.build.json

## typecheck: type-check the library, tests, models and examples
typecheck: node_modules
	npx tsc -p tsconfig.json

## test: run every test layer (K=<pattern> to run only matching tests)
test: node_modules
	$(TEST) tests/*.test.ts

## test-render: smoke and golden checks for every render case
test-render: node_modules
	$(TEST) tests/render.test.ts

## test-validate: every parameter check passes and fails as it should
test-validate: node_modules
	$(TEST) tests/validate.test.ts

## test-layout: post layout, splits, panels and outlines (no kernel)
test-layout: node_modules
	$(TEST) tests/layout.test.ts tests/outline.test.ts

## test-fit: mating features fit (panels, posts, fasteners, bridging, chamfers)
test-fit: node_modules
	$(TEST) tests/fit*.test.ts

## test-tooling: bill of materials, printable parts and the rigframe command
test-tooling: node_modules
	$(TEST) tests/tooling.test.ts

## test-web: the configurator's form covers every parameter, and its links round-trip (no kernel)
test-web: node_modules
	$(TEST) tests/web.test.ts

## test-update: regenerate the golden baselines in tests/golden (review the diff)
test-update: node_modules
	UPDATE_GOLDENS=1 $(NODE) --test tests/render.test.ts

## verify: check each model is valid and matches its declared dimensions
verify: node_modules
	@set -e; for m in $(SELECT); do \
		mkdir -p $(OUT)/$$m; \
		$(BREP) verify models/$$m.brep.ts --check --json $(OUT)/$$m/report.json > /dev/null \
			&& echo "  ok    $$m" || { echo "  FAIL  $$m (see $(OUT)/$$m/report.json)"; exit 1; }; \
	done

## render: render each model's preview into media/<name>.png (needs ImageMagick)
render: node_modules
	$(NODE) scripts/render.mjs $(SELECT)

## hero: draw the README's pictures into media/hero*.png (PICTURE=<name>, FRAMES=<n>, fewer for a draft)
hero: build
	$(NODE) scripts/hero.ts $(FRAMES) $(PICTURE)

## web-picture: draw the configurator into media/configurator.png, for the docs
web-picture: node_modules
	$(NODE) scripts/web-picture.ts

## preview: open the live viewer for MODEL, re-evaluating on save
preview: node_modules
	@test -n "$(MODEL)" || { echo "usage: make preview MODEL=<name>  (one of: $(MODELS))"; exit 2; }
	$(BREP) preview models/$(MODEL).brep.ts --watch

## bom: print the bill of materials (CONFIG=frame.json, SET="key=value ...")
bom: node_modules
	@$(NODE) src/cli.ts bom $(FRAME)

## export: write every printable part as STEP + STL into out/export (CONFIG=, SET=)
export: node_modules
	$(NODE) src/cli.ts export $(FRAME) --out $(OUT)/export

## calibrate: write the dovetail's calibration ladders as STEP + STL into out/calibration (CONFIG=, SET=)
calibrate: node_modules
	@$(NODE) src/cli.ts calibrate $(FRAME) --out $(OUT)/calibration

## examples: verify the examples, which use the built package as a consumer would
examples: build
	$(MAKE) -C examples verify

## web: run the configurator locally at http://localhost:5174/
web: node_modules
	npx vite web

## web-build: type-check and build the configurator into web/dist, a static site
web-build: node_modules
	npx tsc -p web
	npx vite build web

## all: typecheck, test, verify, build, the examples and the configurator, as CI does
all: typecheck test verify build examples web-build

## clean: remove generated output (keeps the media/ previews)
clean:
	rm -rf $(OUT) dist web/dist

.PHONY: help install build typecheck test test-render test-validate test-layout test-fit test-tooling \
	test-web test-update verify render hero web-picture preview bom export calibrate examples web web-build all clean

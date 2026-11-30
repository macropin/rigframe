# The radio go box on its own: its parts, its previews, its tests and its bill of
# materials. Every recipe is ../Makefile's, which drives all the examples; this one
# hands it the go box's own models, so `make -C examples/radio-go-box render`
# re-renders only these previews. MODEL=<name> picks one (e.g. MODEL=top-plate-0).

MODELS  := $(patsubst %.brep.ts,%,$(wildcard *.brep.ts))
MODEL   ?=
SELECT  := $(addprefix radio-go-box/,$(or $(MODEL),$(MODELS)))
SUB     := $(MAKE) --no-print-directory -C ..

.DEFAULT_GOAL := help

## help: list the targets and the go box's models
help:
	@echo "radio-go-box — make targets:"
	@echo
	@sed -n 's/^## //p' $(MAKEFILE_LIST) | awk -F': ' '{printf "  \033[1m%-8s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "models: $(MODELS)"
	@echo

## verify: check each part against its expected block
verify:
	@$(SUB) verify MODEL="$(SELECT)"

## render: render each part's preview into media/
render:
	@$(SUB) render MODEL="$(SELECT)"

## export: write each part as STEP + STL into out/examples/radio-go-box/
export:
	@$(SUB) export MODEL="$(SELECT)"

## test: the fit cases, the placement checks and the bill of materials
test:
	@$(SUB) test

## bom: print the bill of materials, every screw length worked out from the geometry
bom:
	@$(SUB) bom

.PHONY: help verify render export test bom

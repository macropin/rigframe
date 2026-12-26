# Configurator

[← README](../README.md)

A page that designs a frame in the browser, published at
[macropin.github.io/rigframe](https://macropin.github.io/rigframe/). This library builds the frame
there, in the browser, so nothing is uploaded.

![The configurator: a form of sliders for the box's size and levels beside a 3D preview of a closed box](../media/configurator.png)

## Use it

- **The form** has a field for every parameter, grouped as in [parameters.md](parameters.md) and
  showing only those that apply.
- **The preview** shows the assembly in 3D, together or exploded.
- **The parts list** has every printable part to download as STL or STEP, in its print orientation,
  with how many to print.
- **The bill of materials** lists the parts to print and the hardware to buy.

A combination of parameters that fails a [check](features.md#validation) shows its message by the
form instead of a preview.

## Keep a design

The parameters ride in the link: *Copy link* and send it, or bookmark it. *Save frame.json* writes
them to a file, for the `rigframe` command to read:

```bash
npx rigframe export --config frame.json
```

## Run it yourself

Its source is in [web/](../web/). From a clone of this repository, with Node 24+:

```bash
make web
```

It installs what it needs, then serves the page at <http://localhost:5174/>. `make web-build` builds
it into `web/dist` instead, a static site to put on any web server.

How the page is built is in [development.md](development.md#configurator).

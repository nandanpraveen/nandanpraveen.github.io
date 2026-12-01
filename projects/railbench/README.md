# RailBench

RailBench is an interactive processor power-integrity simulation. Change where a decoupling capacitor sits or when four illustrative cores start switching. The scope compares the selected footprint with the other footprint using the same capacitance and wake schedule.

The circuit is in [model.mjs](model.mjs). The voltages are simulated using the stated lumped model. The 3D board shows the relative layout and switching sequence.

Serve the portfolio root with `python3 -m http.server` and open `/projects/railbench/`. The deployed page uses the checked-in board bundle. Run `node projects/railbench/model.test.mjs` from the portfolio root to check all control combinations.

To rebuild the board bundle after changing `board.mjs`, run these commands from this directory in a working checkout.

```sh
npm install --no-save --no-package-lock three@0.187.0 esbuild@0.28.2
npx --no-install esbuild board.mjs --bundle --minify --format=esm --target=es2022 --external:./model.mjs --outfile=board.bundle.mjs
```

Three.js is distributed under the [MIT license](THREE-LICENSE.txt).

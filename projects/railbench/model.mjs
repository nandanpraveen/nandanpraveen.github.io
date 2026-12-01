export const supply = 1.8;
export const floor = 1.70;
export const start = -20;
export const end = 240;
export const step = 0.25;
export const routes = { near: 4, far: 26 };
export const coreDelay = 18;
const sourceR = 0.08;
const sourceL = 7;
const capR = 0.035;
const idle = 0.08;
const coreCurrent = 0.10;
const shutdown = 155;

export function coreStart(index, wake) {
  return wake === 'staggered' ? index * coreDelay : 0;
}

export function activeFraction(t, index, wake, rise) {
  const edge = t < shutdown ? t - coreStart(index, wake) : shutdown + rise - t;
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, edge / rise)));
}

function demand(t, wake, rise) {
  let current = idle;
  let slope = 0;
  for (let core = 0; core < 4; core++) {
    const edge = t < shutdown ? t - coreStart(core, wake) : shutdown + rise - t;
    current += coreCurrent * activeFraction(t, core, wake, rise);
    if (edge > 0 && edge < rise) {
      slope += Math.sign(shutdown - t) * coreCurrent * Math.PI / (2 * rise)
        * Math.sin(Math.PI * edge / rise);
    }
  }
  return [current, slope];
}

// Units are volts, amps, nanoseconds, nanohenries, nanofarads and ohms.
// KCL gives capacitor current from source and load currents. Differentiating
// KCL gives the rail voltage from the two series RL branches and load slope.
export function simulate({ placement, capacitance, wake, rise = 12 }, dt = step) {
  const capL = 0.55 + 0.22 * routes[placement];
  const voltage = (t, sourceCurrent, capVoltage) => {
    const [load, slope] = demand(t, wake, rise);
    const capCurrent = sourceCurrent - load;
    const rail = ((supply - sourceR * sourceCurrent) * capL
      + (capVoltage + capR * capCurrent) * sourceL - slope * sourceL * capL)
      / (sourceL + capL);
    return [rail, capCurrent, load];
  };
  const derivative = (time, sourceCurrent, capVoltage) => {
    const [rail, capCurrent] = voltage(time, sourceCurrent, capVoltage);
    return [(supply - sourceR * sourceCurrent - rail) / sourceL, capCurrent / capacitance];
  };

  const count = Math.round((end - start) / dt);
  const points = [];
  let sourceCurrent = idle;
  let capVoltage = supply - sourceR * idle;
  let minimum = { t: start, rail: Infinity };
  for (let i = 0; i <= count; i++) {
    const t = start + i * dt;
    const [rail, , load] = voltage(t, sourceCurrent, capVoltage);
    const point = { t, rail, load };
    points.push(point);
    if (rail < minimum.rail) minimum = point;
    if (i === count) break;

    const [aI, aV] = derivative(t, sourceCurrent, capVoltage);
    const [bI, bV] = derivative(t + dt / 2, sourceCurrent + aI * dt / 2, capVoltage + aV * dt / 2);
    const [cI, cV] = derivative(t + dt / 2, sourceCurrent + bI * dt / 2, capVoltage + bV * dt / 2);
    const [dI, dV] = derivative(t + dt, sourceCurrent + cI * dt, capVoltage + cV * dt);
    sourceCurrent += dt * (aI + 2 * bI + 2 * cI + dI) / 6;
    capVoltage += dt * (aV + 2 * bV + 2 * cV + dV) / 6;
  }
  return { points, minimum, capL };
}

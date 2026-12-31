// Unit definitions and the shared converter logic used by every converter page.
import type { CalcLogic, Values } from './types';

export interface Unit {
  id: string;
  /** Singular name, e.g. 'inch'. */
  name: string;
  plural: string;
  symbol: string;
  /** How many base units one of this unit equals (not used for temperature). */
  factor: number;
  system?: 'US' | 'Metric';
}

export interface UnitGroup {
  id: string;
  name: string;
  base: string;
  units: Unit[];
  defaults: [string, string, number];
}

const u = (id: string, name: string, plural: string, symbol: string, factor: number, system?: 'US' | 'Metric'): Unit => ({ id, name, plural, symbol, factor, system });

export const GROUPS: Record<string, UnitGroup> = {
  length: {
    id: 'length',
    name: 'Length',
    base: 'm',
    defaults: ['in', 'cm', 12],
    units: [
      u('in', 'inch', 'inches', 'in', 0.0254, 'US'),
      u('ft', 'foot', 'feet', 'ft', 0.3048, 'US'),
      u('yd', 'yard', 'yards', 'yd', 0.9144, 'US'),
      u('mi', 'mile', 'miles', 'mi', 1609.344, 'US'),
      u('mm', 'millimeter', 'millimeters', 'mm', 0.001, 'Metric'),
      u('cm', 'centimeter', 'centimeters', 'cm', 0.01, 'Metric'),
      u('m', 'meter', 'meters', 'm', 1, 'Metric'),
      u('km', 'kilometer', 'kilometers', 'km', 1000, 'Metric'),
      u('nmi', 'nautical mile', 'nautical miles', 'nmi', 1852),
    ],
  },
  weight: {
    id: 'weight',
    name: 'Weight',
    base: 'kg',
    defaults: ['lb', 'kg', 150],
    units: [
      u('oz', 'ounce', 'ounces', 'oz', 0.028349523125, 'US'),
      u('lb', 'pound', 'pounds', 'lb', 0.45359237, 'US'),
      u('st', 'stone', 'stone', 'st', 6.35029318),
      u('ton', 'US ton', 'US tons', 'ton', 907.18474, 'US'),
      u('mg', 'milligram', 'milligrams', 'mg', 0.000001, 'Metric'),
      u('g', 'gram', 'grams', 'g', 0.001, 'Metric'),
      u('kg', 'kilogram', 'kilograms', 'kg', 1, 'Metric'),
      u('t', 'metric ton', 'metric tons', 't', 1000, 'Metric'),
    ],
  },
  volume: {
    id: 'volume',
    name: 'Volume',
    base: 'L',
    defaults: ['gal', 'l', 5],
    units: [
      u('tsp', 'US teaspoon', 'US teaspoons', 'tsp', 0.00492892159375, 'US'),
      u('tbsp', 'US tablespoon', 'US tablespoons', 'tbsp', 0.01478676478125, 'US'),
      u('floz', 'US fluid ounce', 'US fluid ounces', 'fl oz', 0.0295735295625, 'US'),
      u('cup', 'US cup', 'US cups', 'cup', 0.2365882365, 'US'),
      u('pt', 'US pint', 'US pints', 'pt', 0.473176473, 'US'),
      u('qt', 'US quart', 'US quarts', 'qt', 0.946352946, 'US'),
      u('gal', 'US gallon', 'US gallons', 'gal', 3.785411784, 'US'),
      u('ml', 'milliliter', 'milliliters', 'mL', 0.001, 'Metric'),
      u('l', 'liter', 'liters', 'L', 1, 'Metric'),
      u('m3', 'cubic meter', 'cubic meters', 'm³', 1000, 'Metric'),
      u('ft3', 'cubic foot', 'cubic feet', 'ft³', 28.316846592, 'US'),
      u('in3', 'cubic inch', 'cubic inches', 'in³', 0.016387064, 'US'),
      u('yd3', 'cubic yard', 'cubic yards', 'yd³', 764.554857984, 'US'),
    ],
  },
  area: {
    id: 'area',
    name: 'Area',
    base: 'm²',
    defaults: ['sqft', 'sqm', 1500],
    units: [
      u('sqin', 'square inch', 'square inches', 'in²', 0.00064516, 'US'),
      u('sqft', 'square foot', 'square feet', 'ft²', 0.09290304, 'US'),
      u('sqyd', 'square yard', 'square yards', 'yd²', 0.83612736, 'US'),
      u('acre', 'acre', 'acres', 'ac', 4046.8564224, 'US'),
      u('sqmi', 'square mile', 'square miles', 'mi²', 2589988.110336, 'US'),
      u('sqcm', 'square centimeter', 'square centimeters', 'cm²', 0.0001, 'Metric'),
      u('sqm', 'square meter', 'square meters', 'm²', 1, 'Metric'),
      u('ha', 'hectare', 'hectares', 'ha', 10000, 'Metric'),
      u('sqkm', 'square kilometer', 'square kilometers', 'km²', 1000000, 'Metric'),
    ],
  },
  speed: {
    id: 'speed',
    name: 'Speed',
    base: 'm/s',
    defaults: ['mph', 'kmh', 65],
    units: [
      u('mph', 'mile per hour', 'miles per hour', 'mph', 0.44704, 'US'),
      u('fps', 'foot per second', 'feet per second', 'ft/s', 0.3048, 'US'),
      u('kmh', 'kilometer per hour', 'kilometers per hour', 'km/h', 1 / 3.6, 'Metric'),
      u('ms', 'meter per second', 'meters per second', 'm/s', 1, 'Metric'),
      u('kn', 'knot', 'knots', 'kn', 1852 / 3600),
    ],
  },
  temperature: {
    id: 'temperature',
    name: 'Temperature',
    base: '°C',
    defaults: ['f', 'c', 72],
    units: [u('f', 'degree Fahrenheit', 'degrees Fahrenheit', '°F', 1, 'US'), u('c', 'degree Celsius', 'degrees Celsius', '°C', 1, 'Metric'), u('k', 'kelvin', 'kelvins', 'K', 1)],
  },
  data: {
    id: 'data',
    name: 'Data storage',
    base: 'byte',
    defaults: ['gb', 'mb', 1],
    units: [
      u('bit', 'bit', 'bits', 'b', 0.125),
      u('byte', 'byte', 'bytes', 'B', 1),
      u('kb', 'kilobyte', 'kilobytes', 'KB', 1e3),
      u('mb', 'megabyte', 'megabytes', 'MB', 1e6),
      u('gb', 'gigabyte', 'gigabytes', 'GB', 1e9),
      u('tb', 'terabyte', 'terabytes', 'TB', 1e12),
      u('kib', 'kibibyte', 'kibibytes', 'KiB', 1024),
      u('mib', 'mebibyte', 'mebibytes', 'MiB', 1024 ** 2),
      u('gib', 'gibibyte', 'gibibytes', 'GiB', 1024 ** 3),
      u('tib', 'tebibyte', 'tebibytes', 'TiB', 1024 ** 4),
    ],
  },
};

/** Up to 6 significant figures, no floating-point noise, thousands separators. */
export function fmtUnit(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-7) return n.toExponential(4).replace('e', ' × 10^').replace('+', '');
  const r = Number(n.toPrecision(abs >= 1e6 ? 10 : 6));
  return r.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

function toC(v: number, from: string): number {
  return from === 'f' ? ((v - 32) * 5) / 9 : from === 'k' ? v - 273.15 : v;
}
function fromC(c: number, to: string): number {
  return to === 'f' ? (c * 9) / 5 + 32 : to === 'k' ? c + 273.15 : c;
}

export function convert(group: UnitGroup, value: number, from: string, to: string): number {
  if (group.id === 'temperature') return fromC(toC(value, from), to);
  const a = group.units.find((x) => x.id === from)!;
  const b = group.units.find((x) => x.id === to)!;
  return (value * a.factor) / b.factor;
}

export const unitWord = (un: Unit, n: number) => (Math.abs(n) === 1 ? un.name : un.plural);

/** Plain-language formula for converting `from` to `to`. */
export function formulaText(group: UnitGroup, from: Unit, to: Unit): string {
  if (group.id === 'temperature') {
    const key = `${from.id}>${to.id}`;
    const map: Record<string, string> = {
      'f>c': '°C = (°F − 32) × 5 ÷ 9',
      'c>f': '°F = °C × 9 ÷ 5 + 32',
      'c>k': 'K = °C + 273.15',
      'k>c': '°C = K − 273.15',
      'f>k': 'K = (°F − 32) × 5 ÷ 9 + 273.15',
      'k>f': '°F = (K − 273.15) × 9 ÷ 5 + 32',
    };
    return map[key] ?? `${to.symbol} = ${from.symbol}`;
  }
  const f = from.factor / to.factor;
  return f >= 1 ? `${to.plural} = ${from.plural} × ${fmtUnit(f)}` : `${to.plural} = ${from.plural} ÷ ${fmtUnit(1 / f)}`;
}

export function converterCalc(groupId: string): CalcLogic {
  const group = GROUPS[groupId];
  const options = group.units.map((x) => ({ value: x.id, label: `${x.plural[0].toUpperCase()}${x.plural.slice(1)} (${x.symbol})` }));
  const [dFrom, dTo, dVal] = group.defaults;
  return {
    fields: [
      { id: 'value', label: 'Value', type: 'number', default: dVal, min: -1e15, max: 1e15 },
      { id: 'from', label: 'From', type: 'select', default: dFrom, options, half: true },
      { id: 'to', label: 'To', type: 'select', default: dTo, options, half: true },
    ],
    compute(v: Values) {
      const from = group.units.find((x) => x.id === v.from)!;
      const to = group.units.find((x) => x.id === v.to)!;
      if (group.id === 'temperature' && toC(v.value, v.from) < -273.15) return { error: 'That is below absolute zero (−273.15 °C, −459.67 °F), the lowest possible temperature.' };
      const out = convert(group, v.value, v.from, v.to);
      const steps =
        group.id === 'temperature'
          ? [formulaText(group, from, to), `${fmtUnit(v.value)} ${from.symbol} = ${fmtUnit(out)} ${to.symbol}`]
          : [
              `1 ${from.name} = ${fmtUnit(from.factor / to.factor)} ${unitWord(to, from.factor / to.factor)}`,
              formulaText(group, from, to),
              `${fmtUnit(v.value)} × ${fmtUnit(from.factor / to.factor)} = ${fmtUnit(out)} ${to.symbol}`,
            ];
      return {
        primary: { label: `${fmtUnit(v.value)} ${unitWord(from, v.value)} in ${to.plural}`, value: `${fmtUnit(out)} ${to.symbol}`, n: out },
        summary: `${fmtUnit(v.value)} ${unitWord(from, v.value)} equals ${fmtUnit(out)} ${unitWord(to, out)}.`,
        items: group.units.filter((x) => x.id !== v.from && x.id !== v.to).map((x) => ({ label: `${x.plural[0].toUpperCase()}${x.plural.slice(1)}`, value: `${fmtUnit(convert(group, v.value, v.from, x.id))} ${x.symbol}` })),
        steps,
      };
    },
  };
}

/** Popular conversions that get their own page at /convert/<from>-to-<to>/ . */
export const PAIRS: [string, string, string][] = [
  ['length', 'in', 'cm'], ['length', 'cm', 'in'], ['length', 'ft', 'm'], ['length', 'm', 'ft'], ['length', 'mi', 'km'], ['length', 'km', 'mi'],
  ['length', 'in', 'ft'], ['length', 'ft', 'in'], ['length', 'in', 'mm'], ['length', 'mm', 'in'], ['length', 'yd', 'm'], ['length', 'm', 'yd'],
  ['length', 'cm', 'ft'], ['length', 'ft', 'cm'], ['length', 'yd', 'ft'], ['length', 'ft', 'yd'], ['length', 'm', 'in'], ['length', 'ft', 'mi'], ['length', 'mi', 'ft'],
  ['weight', 'lb', 'kg'], ['weight', 'kg', 'lb'], ['weight', 'oz', 'g'], ['weight', 'g', 'oz'], ['weight', 'lb', 'oz'], ['weight', 'oz', 'lb'],
  ['weight', 'g', 'lb'], ['weight', 'lb', 'g'], ['weight', 'st', 'lb'], ['weight', 'lb', 'st'], ['weight', 'kg', 'st'], ['weight', 'ton', 'lb'], ['weight', 'g', 'kg'], ['weight', 'kg', 'oz'],
  ['temperature', 'f', 'c'], ['temperature', 'c', 'f'], ['temperature', 'c', 'k'], ['temperature', 'k', 'c'], ['temperature', 'f', 'k'],
  ['volume', 'gal', 'l'], ['volume', 'l', 'gal'], ['volume', 'cup', 'ml'], ['volume', 'ml', 'cup'], ['volume', 'floz', 'ml'], ['volume', 'ml', 'floz'],
  ['volume', 'tbsp', 'tsp'], ['volume', 'tsp', 'tbsp'], ['volume', 'cup', 'tbsp'], ['volume', 'tbsp', 'cup'], ['volume', 'cup', 'floz'], ['volume', 'floz', 'cup'],
  ['volume', 'qt', 'l'], ['volume', 'l', 'qt'], ['volume', 'pt', 'cup'], ['volume', 'qt', 'cup'], ['volume', 'gal', 'qt'], ['volume', 'l', 'floz'], ['volume', 'tsp', 'ml'], ['volume', 'tbsp', 'ml'], ['volume', 'ft3', 'gal'], ['volume', 'yd3', 'ft3'],
  ['area', 'sqft', 'sqm'], ['area', 'sqm', 'sqft'], ['area', 'acre', 'sqft'], ['area', 'sqft', 'acre'], ['area', 'ha', 'acre'], ['area', 'acre', 'ha'], ['area', 'sqft', 'sqyd'], ['area', 'sqmi', 'acre'],
  ['speed', 'mph', 'kmh'], ['speed', 'kmh', 'mph'], ['speed', 'kn', 'mph'], ['speed', 'mph', 'fps'], ['speed', 'ms', 'mph'],
  ['data', 'mb', 'gb'], ['data', 'gb', 'mb'], ['data', 'kb', 'mb'], ['data', 'gb', 'tb'], ['data', 'mb', 'kb'],
];

export const pairSlug = (g: UnitGroup, from: string, to: string) => {
  const s = (id: string) => g.units.find((x) => x.id === id)!.plural.replace(/^US /, '').replace(/\s+/g, '-').replace('degrees-', '').toLowerCase();
  return `${s(from)}-to-${s(to)}`;
};

/** Values for the reference table on a pair page. */
export function tableValues(group: UnitGroup, from: string): number[] {
  if (group.id === 'temperature') return from === 'f' ? [-40, 0, 32, 50, 68, 72, 86, 98.6, 100, 212, 350, 400, 450] : from === 'c' ? [-40, -18, 0, 10, 20, 25, 30, 37, 100, 180, 200, 220] : [0, 100, 233.15, 273.15, 293.15, 300, 310.15, 373.15];
  return [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 250, 500, 1000];
}

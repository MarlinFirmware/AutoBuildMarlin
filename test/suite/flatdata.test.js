#!/usr/bin/env node
/**
 * Auto Build Marlin — Flat config data tests
 *
 * `enabled` in flat data is the defined state of an option (uncommented), never the
 * result of evaluating the #if conditions around it. These tests guard that, because
 * confusing the two silently turns most of a migrated config.ini into comments.
 *
 * Usage:
 *   node test/suite/flatdata.test.js
 */

'use strict';

// schema.js expects these browser/Marlin helpers
global.jQuery = { noConflict() { return this; } };
global.$ = global.jQuery;
global.window = { jQuery: global.jQuery };
String.prototype.dequote = function () { return this.replace(/^\s*"|"\s*$/g, '').replace(/\\/g, ''); };
String.prototype.toTitleCase = function () { return this.replace(/\b([A-Z])(\w+)\b/gi, (_, a, b) => a.toUpperCase() + b.toLowerCase()); };
String.prototype.toLabel = function () { return this.replace(/[\[\]]/g, '').replace(/_/g, ' ').toTitleCase(); };
Number.prototype.limit = function (a, b) { return b == null ? (this > a ? a : this) : (this < a ? a : this > b ? b : this); };

const { parseConfigsToFlatData, flatDataToConfigIni } = require('../../abm/flatdata');

const CONFIG = `
#define CONFIGURATION_H_VERSION 02010300
#define EXTRUDERS 1
//#define PSU_CONTROL
#define DEFAULT_AXIS_STEPS_PER_UNIT   { 81, 82, 401, 93 }
//#define S_CURVE_ACCELERATION
#define MOTHERBOARD BOARD_RAMPS_14_EFB
`;

const ADV = `
#define CONFIGURATION_ADV_H_VERSION 02010300
#define THERMAL_PROTECTION_PERIOD 40 // Seconds
// An option inside a block whose condition is false still counts as defined
#if ENABLED(S_CURVE_ACCELERATION)
  #define SCURVE_ONLY_OPTION 7
#endif
// One name on two branches: the enabled one wins, whichever comes first
#if ENABLED(PSU_CONTROL)
  //#define BRANCHED_OPTION 1
#else
  #define BRANCHED_OPTION 2
#endif
#if ENABLED(PSU_CONTROL)
  #define BRANCHED_OPTION_LATER 5
#else
  //#define BRANCHED_OPTION_LATER 6
#endif
`;

const TESTS = [
  {
    name: 'enabled means #define\'d, not "requirements passed"',
    run: () => {
      const e = [], d = parseConfigsToFlatData(CONFIG, ADV);
      const want = { EXTRUDERS: true, PSU_CONTROL: false, DEFAULT_AXIS_STEPS_PER_UNIT: true, S_CURVE_ACCELERATION: false,
                     MOTHERBOARD: true, THERMAL_PROTECTION_PERIOD: true, SCURVE_ONLY_OPTION: true };
      for (const [n, on] of Object.entries(want))
        if (!d[n] || d[n].enabled !== on) e.push(`${n}: expected enabled=${on}, got ${JSON.stringify(d[n])}`);
      return e;
    }
  },
  {
    name: 'values are kept, version defines are skipped',
    run: () => {
      const e = [], d = parseConfigsToFlatData(CONFIG, ADV);
      if (d.DEFAULT_AXIS_STEPS_PER_UNIT?.value !== '{ 81, 82, 401, 93 }') e.push('DEFAULT_AXIS_STEPS_PER_UNIT value: ' + JSON.stringify(d.DEFAULT_AXIS_STEPS_PER_UNIT));
      if (d.EXTRUDERS?.value !== '1') e.push('EXTRUDERS value: ' + JSON.stringify(d.EXTRUDERS));
      if ('CONFIGURATION_H_VERSION' in d || 'CONFIGURATION_ADV_H_VERSION' in d) e.push('version defines must be skipped');
      return e;
    }
  },
  {
    name: 'an option defined on several #if branches is enabled if any branch defines it',
    run: () => {
      const e = [], d = parseConfigsToFlatData(CONFIG, ADV);
      if (d.BRANCHED_OPTION?.enabled !== true || d.BRANCHED_OPTION?.value !== '2') e.push('BRANCHED_OPTION: ' + JSON.stringify(d.BRANCHED_OPTION));
      if (d.BRANCHED_OPTION_LATER?.enabled !== true || d.BRANCHED_OPTION_LATER?.value !== '5') e.push('BRANCHED_OPTION_LATER: ' + JSON.stringify(d.BRANCHED_OPTION_LATER));
      return e;
    }
  },
  {
    name: 'config.ini: defined options are live lines, the rest are comments',
    run: () => {
      const e = [], ini = flatDataToConfigIni(parseConfigsToFlatData(CONFIG, ADV), { header: false }), lines = ini.split('\n');
      const live = n => lines.some(l => new RegExp(`^${n}\\s+=`).test(l)),
         comment = n => lines.some(l => new RegExp(`^# ${n}\\s+=`).test(l));
      for (const n of ['extruders', 'default_axis_steps_per_unit', 'motherboard', 'thermal_protection_period'])
        if (!live(n)) e.push(`${n} should be a live line`);
      for (const n of ['psu_control', 's_curve_acceleration'])
        if (!comment(n) || live(n)) e.push(`${n} should be a comment only`);
      if (!lines.some(l => /^default_axis_steps_per_unit\s+=\s+\{ 81, 82, 401, 93 \}$/.test(l))) e.push('steps value not written');
      return e;
    }
  },
  {
    name: 'every #define in the text is enabled in the flat data (and nothing else is)',
    run: () => {
      const e = [], d = parseConfigsToFlatData(CONFIG, ADV), skip = ['CONFIGURATION_H_VERSION', 'CONFIGURATION_ADV_H_VERSION'];
      const defined = new Set();
      for (const t of [CONFIG, ADV]) for (const m of t.matchAll(/^[ \t]*#define[ \t]+(\w+)/gm)) if (!skip.includes(m[1])) defined.add(m[1]);
      const enabled = new Set(Object.entries(d).filter(([, v]) => v.enabled).map(([n]) => n));
      for (const n of defined) if (!enabled.has(n)) e.push(`${n} is #define'd but not enabled`);
      for (const n of enabled) if (!defined.has(n)) e.push(`${n} is enabled but not #define'd`);
      return e;
    }
  },
];

console.log('\n  Auto Build Marlin — Flat Config Data Tests\n');
let passed = 0, failed = 0;
for (const t of TESTS) {
  let errors;
  try { errors = t.run(); } catch (err) { errors = ['threw: ' + (err.stack || err.message)]; }
  if (errors.length) { failed++; console.log(`  ❌ FAIL  ${t.name}\n      ${errors.join('\n      ')}`); }
  else               { passed++; console.log(`  ✅ PASS  ${t.name}`); }
}
console.log(`\n  ${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);

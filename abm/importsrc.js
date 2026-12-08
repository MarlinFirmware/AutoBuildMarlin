/**
 * Auto Build Marlin
 * abm/importsrc.js - Locate and read old Marlin config files to import.
 *
 * Kept free of any VSCode API so it can be unit-tested with plain node.
 */

'use strict';

const path = require('path'),
         fs = require('fs');

/**
 * Find the Configuration.h / Configuration_adv.h an "Import" pick refers to.
 *
 * The user may pick a Configuration.h (or _adv) file, a folder holding the files,
 * a Marlin folder, or a whole Marlin project (the files are in <project>/Marlin).
 * Examples folders are the same shape (config/examples/<maker>/<printer>).
 *
 * @param {string} picked  A file or folder path
 * @returns {{ dir: string, config: string, adv: string|null }|null}
 *          Absolute paths of the files found, or null if there is no Configuration.h
 */
function findConfigFiles(picked) {
  if (!picked) return null;

  let start = picked;
  try {
    if (fs.statSync(picked).isFile()) start = path.dirname(picked);
  } catch {
    return null;
  }

  for (const dir of [start, path.join(start, 'Marlin')]) {
    const config = path.join(dir, 'Configuration.h');
    if (!fs.existsSync(config)) continue;
    const adv = path.join(dir, 'Configuration_adv.h');
    return { dir, config, adv: fs.existsSync(adv) ? adv : null };
  }
  return null;
}

/**
 * Read the value of a #define from config text, whether or not it is commented out.
 * (Version defines are never commented out, so only enabled lines are matched.)
 *
 * @param {string} text  Config file text
 * @param {string} name  Option name, e.g. 'CONFIGURATION_H_VERSION'
 * @returns {string}     The value, or '' if the option isn't defined
 */
function defineValue(text, name) {
  const m = String(text || '').match(new RegExp(`^[ \\t]*#define[ \\t]+${name}[ \\t]+(\\S+)`, 'm'));
  return m ? m[1] : '';
}

/**
 * Load the files found by findConfigFiles().
 *
 * @param {{ config: string, adv: string|null }} found
 * @returns {{ configText: string, configAdvText: string, hex: string }}
 *          hex is the CONFIGURATION_H_VERSION (e.g. "02010300"), or '' if missing.
 */
function readConfigFiles(found) {
  const configText = fs.readFileSync(found.config, 'utf8'),
     configAdvText = found.adv ? fs.readFileSync(found.adv, 'utf8') : '';
  return { configText, configAdvText, hex: defineValue(configText, 'CONFIGURATION_H_VERSION') };
}

module.exports = { findConfigFiles, defineValue, readConfigFiles };

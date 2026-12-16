/**
 * Auto Build Marlin
 * abm/flatdata.js - Config text to flat data, and flat data to config.ini.
 *
 * "Flat data" is { 'OPTION': { value, enabled }, ... }, where `enabled` means the
 * option is #define'd (not commented out) in the text. It deliberately does NOT
 * mean the option is active in the build: that depends on the #if conditions around
 * it, which need Configuration.h and the Conditionals files to evaluate (see
 * ConfigSchema.evaluateRequires, used by the config editor). Migration must preserve
 * what the user wrote, so it works with the defined state only.
 *
 * No VSCode API is used here, so it can be tested with plain node.
 */

'use strict';

const { ConfigSchema } = require('./js/schema');

// Options that describe the file or the editor, not the printer
const SKIP = ['CONFIGURATION_H_VERSION', 'CONFIGURATION_ADV_H_VERSION', 'CONFIG_EXAMPLES_DIR', 'LCD_HEIGHT'];

// Add the named items of a schema to the flat data.
// One name may be #define'd on several branches of an #if; keep the enabled one.
function addItems(data, schema) {
  for (const item of schema.iterateDataBySID()) {
    if (!item.name || SKIP.includes(item.name)) continue;
    const enabled = !!item.enabled, old = data[item.name];
    if (old && (old.enabled || !enabled)) continue;
    data[item.name] = { value: String(item.value ?? ''), enabled };
  }
}

/**
 * Parse config text into a ConfigSchema and extract flat data.
 *
 * @param {string} configText      Raw Configuration.h text
 * @param {string} configAdvText   Raw Configuration_adv.h text
 * @returns {object} Flat config data: { 'OPTION_NAME': { value, enabled }, ... }
 */
function parseConfigsToFlatData(configText, configAdvText) {
  const data = {};
  const schema = new ConfigSchema(configText);
  addItems(data, schema);
  // SIDs of the second config start after the first one's, so they don't collide
  if (configAdvText) addItems(data, new ConfigSchema(configAdvText, schema.bysid.length));
  return data;
}

/**
 * Convert flat config data to config.ini format string.
 * Uses the standard Marlin config.ini format: lowercase names padded
 * to 40 characters, ` = `, then the value. Switch-type items (empty
 * values) are written as `on`. Disabled options use `#` comment prefix.
 *
 * @param {object} data     Flat config data: { 'OPTION': { value, enabled }, ... }
 * @param {object} [opts]   Options
 * @param {boolean}[opts.sections]  Include a [config:*] section header
 * @param {string}  [opts.key]      Section key when sections=true (default 'basic')
 * @param {boolean}[opts.header]    Include the standard header block (default true)
 * @returns {string}        config.ini content
 */
function flatDataToConfigIni(data, opts = {}) {
  const fmt = (name, val) => String(name).padEnd(40) + ' = ' + String(val),
       skip = ['CONFIGURATION_H_VERSION', 'CONFIGURATION_ADV_H_VERSION', 'CONFIG_EXAMPLES_DIR', 'LCD_HEIGHT', 'CONFIG_EXPORT'];

  let ini = '';
  if (opts.header !== false) {
    ini += '#\n# Marlin Firmware\n# config.ini — Options to apply before the build\n#\n';
    ini += '# Auto-migrated by Auto Build Marlin Config Updater\n';
    ini += `# ${new Date().toISOString().slice(0, 10)}\n#\n`;
  }

  if (opts.sections)
    ini += `[config:${opts.key || 'basic'}]\n`;

  // Collect items sorted by name
  const items = Object.entries(data)
    .filter(([name]) => !skip.includes(name))
    .sort(([a], [b]) => a.localeCompare(b));

  const enabled   = items.filter(([, item]) =>  item.enabled),
        disabled  = items.filter(([, item]) => !item.enabled);

  for (const [name, item] of enabled) {
    let val = item.value;
    if (val === '' || val === null || val === undefined) val = 'on';
    ini += fmt(name.toLowerCase(), String(val)) + '\n';
  }

  if (disabled.length) {
    ini += '\n#\n# Disabled options\n#\n';
    for (const [name, item] of disabled) {
      let val = item.value;
      if (val === '' || val === null || val === undefined) val = 'on';
      ini += '# ' + fmt(name.toLowerCase(), String(val)) + '\n';
    }
  }

  return ini;
}

module.exports = { parseConfigsToFlatData, flatDataToConfigIni };

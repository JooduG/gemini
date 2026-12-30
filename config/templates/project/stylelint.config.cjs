const master = require("./ignores.master.json");

/** @type {import('stylelint').Config} */
module.exports = {
  // One source of truth for ignore globs
  ignoreFiles: master.linters?.stylelint || [],
  extends: ["stylelint-config-standard", "stylelint-prettier/recommended"],
  rules: {
    // Accept kebab-case and optional BEM modifier: e.g., .card-title, .card-title--editing
    "selector-class-pattern": [
      "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?$",
      { resolveNestedSelectors: true, message: "Expected class selector to be kebab-case, optionally with a BEM modifier (--modifier)." },
    ],
    "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["global", "deep", "slotted"] }],
    "at-rule-no-unknown": [
      true,
      {
        ignoreAtRules: [
          "tailwind",
          "utility",
          "theme",
          "source",
          "config",
          "plugin",
          "custom-variant",
          "variant",
          "reference",
          "apply",
          "layer",
          "slot",
          "import",
        ],
      },
    ],
    "function-no-unknown": [true, { ignoreFunctions: ["theme", "color-mix"] }],
    "import-notation": null,
    "alpha-value-notation": null,
    "custom-property-empty-line-before": null,
  },
};

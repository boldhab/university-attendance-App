const rules = {
  "no-undef": "error",
  "no-unused-vars": "error",
  "no-unreachable": "error",
  "no-console": "error",
};

export default [
  { ignores: ["dist/**", "node_modules/**"] },
  { files: ["**/*.js", "**/*.mjs"], rules },
  {
    files: ["server.mjs", "build.mjs", "test/*.mjs"],
    languageOptions: {
      globals: {
        AbortSignal: "readonly",
        Buffer: "readonly",
        Headers: "readonly",
        URL: "readonly",
        fetch: "readonly",
        process: "readonly",
      },
    },
  },
  {
    files: ["projector.js"],
    languageOptions: {
      globals: {
        AbortController: "readonly",
        document: "readonly",
        window: "readonly",
        performance: "readonly",
        fetch: "readonly",
        clearTimeout: "readonly",
        setTimeout: "readonly",
        setInterval: "readonly",
      },
    },
  },
];

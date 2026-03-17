export default {
  transform: {
    "^.+\\.js$": "babel-jest",
  },
  coverage: {
    provider: "babel",
    reporter: ["text", "lcov"],
    collectCoverageFrom: ["src/**/*.{js,jsx}"], // adjust to your file pattern
  },
};

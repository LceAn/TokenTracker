// The package version tracks the embedded engine. The independently shipped
// application (including its CLI) follows the version in desktop/FORK_VERSION.
const fs = require("node:fs");
const path = require("node:path");

function productVersion() {
  const file = path.join(__dirname, "..", "..", "FORK_VERSION");
  try {
    const version = fs.readFileSync(file, "utf8").trim();
    if (/^\d+\.\d+\.\d+$/.test(version)) return version;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return require("../../package.json").version;
}

module.exports = { productVersion };

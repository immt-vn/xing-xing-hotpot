const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const scriptPath = path.join(
    __dirname,
    "../public/staff/js/staff-realtime.js"
);

test("staff realtime client parses as a browser script", () => {
    const source = fs.readFileSync(scriptPath, "utf8");

    assert.doesNotThrow(() => new vm.Script(source));
});

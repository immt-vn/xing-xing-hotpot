const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const projectRoot = path.resolve(__dirname, "..");

function collectJavaScriptFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true })
        .flatMap(entry => {
            const entryPath = path.join(directory, entry.name);

            if (entry.isDirectory()) {
                if ([".git", "node_modules"].includes(entry.name)) {
                    return [];
                }

                return collectJavaScriptFiles(entryPath);
            }

            return entry.isFile() && entry.name.endsWith(".js")
                ? [entryPath]
                : [];
        });
}

test("all project JavaScript files parse without syntax errors", () => {
    const files = collectJavaScriptFiles(projectRoot);

    assert.ok(files.length > 0, "Expected to find project JavaScript files");

    for (const file of files) {
        const source = fs.readFileSync(file, "utf8");
        new vm.Script(source, { filename: file });
    }
});

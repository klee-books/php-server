import assert from "node:assert/strict";
import { PhpNode } from "php-wasm/PhpNode";
import { VFS } from "../Klee/web/assets/vfs.js";
import { initializeWithPHP } from "./src/php-server.js";

const vfs = new VFS();
const encoder = new TextEncoder();

vfs.writeFile(
    "main.php",
    encoder.encode(`echo "Hello, World!\\n";
$word = "cabbage";`)
);

const php = new PhpNode({ version: "8.4" });

const service = await initializeWithPHP(php, "main.php", vfs);

console.log("Initialization output:");
console.log(JSON.stringify(service.initializationResult.result));

assert.equal(
    service.initializationResult.result,
    "Hello, World!\n"
);
console.log("✓ Initialization executed the PHP source");

const word = await service.do("$word");

assert.equal(word.result, "cabbage");
console.log("✓ Initialization preserved the PHP variable");

console.log("\nAll tests passed.");

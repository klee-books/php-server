import assert from "node:assert/strict";
import { PhpNode } from "php-wasm/PhpNode";
import { VFS } from "../Klee/web/assets/vfs.js";
import { initializeWithPHP } from "./src/php-server.js";
import { initialize } from "./src/php-server.js";

const vfs = new VFS();

async function test(name, operation) {
    await operation();
    console.log(`✓ ${name}`);
}

const service = await initializeWithPHP(
    new PhpNode({ version: "8.4" }),
    "main.php",
    vfs
);

console.log("PHP initialized.");

await test("Initialization result", async () => {
    assert.deepEqual(service.initializationResult.errorReport, []);
    assert.deepEqual(service.errorReport, []);
});

await test("Persistent PHP variables", async () => {
    assert.equal((await service.do('$klee_name = "World"')).result, "World");
    assert.equal((await service.do("$klee_name")).result, "World");
});

await test("Persistent PHP functions", async () => {
    await service.do(`eval('function klee_greeting() {
        return "Hello from Klee";
    }')`);

    assert.equal((await service.do("klee_greeting()")).result, "Hello from Klee");
});

await test("PHP imports a Klee VFS file", async () => {
    const encoder = new TextEncoder();

    vfs.writeFile("helper.php", encoder.encode(`<?php
function klee_helper() {
    return "Loaded from Klee VFS";
}
`));

    await service.do('require "helper.php";');
    assert.equal((await service.do("klee_helper()")).result, "Loaded from Klee VFS");
});

await test("PHP writes directly to Klee VFS", async () => {
    await service.do('file_put_contents("from-php.txt", "Written by PHP")');

    const decoder = new TextDecoder();
    assert.equal(decoder.decode(vfs.readFile("from-php.txt")), "Written by PHP");
});

await test("say executes PHP", async () => {
    assert.equal((await service.say('"Hello from say"')).result, "Hello from say");
});

await test("highlight is an identity function", async () => {
    const source = '<?php echo "Hello";';
    assert.equal(service.highlight(source), source);
});

const syntaxOnly = await initialize("main.php", null);

await test("Syntax-only service has no errors", async () => {
    assert.deepEqual(syntaxOnly.errorReport, []);
    assert.deepEqual(syntaxOnly.initializationResult.errorReport, []);
});

await test("Syntax-only highlight is an identity function", async () => {
    const source = '<?php echo "Hello";';
    assert.equal(syntaxOnly.highlight(source), source);
});

await test("Syntax-only execution throws", async () => {
    assert.throws(() => syntaxOnly.do("echo 'Hello';"));
    assert.throws(() => syntaxOnly.say("echo 'Hello';"));
});

console.log("\nAll tests passed.");
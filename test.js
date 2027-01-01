import assert from "node:assert/strict";
import { highlight } from "./src/php-highlighter.js";

async function test(name, source, expected) {
    const html = await highlight(source);

    for (const item of expected) {
        assert.ok(
            html.includes(item),
            `${name}: expected highlighted output to contain ${JSON.stringify(item)}\n\n${html}`
        );
    }

    console.log(`✓ ${name}`);
}

console.log("Testing PHP TextMate highlighter.\n");

await test(
    "PHP keywords",
    '<?php if (true) { echo "Hello"; }',
    ['class="keyword"']
);

await test(
    "PHP variables",
    '<?php $word = "cabbage";',
    ['class="variable"']
);

await test(
    "PHP strings",
    '<?php $word = "cabbage";',
    ['class="string"']
);

await test(
    "PHP comments",
    '<?php // A comment',
    ['class="comment"']
);

await test(
    "PHP brackets",
    '<?php function greet() { return "Hello"; }',
    ['class="bracket-']
);

await test(
    "Bare PHP source",
    'echo "Hello";',
    ['class="support-function"', 'class="string"']
);

console.log("\nAll highlighter tests passed.");
import { PhpNode } from "php-wasm/PhpNode";

const php = new PhpNode({
    version: "8.4",
    ini: `
display_errors=1
log_errors=1
error_reporting=-1
`
});

await php.binary;

const outputEvents = [];
const errorEvents = [];

php.addEventListener("output", event => {
    outputEvents.push(event.detail);
});

php.addEventListener("error", event => {
    errorEvents.push(event.detail);
});

console.log("Testing php.run() with a syntax error.\n");

const exitCode = await php.run(`<?php
ocho "Hello from PHP!\\n";
$word = "cabbage";
`);

console.log("php.run exit code:", exitCode);
console.log("Output events:", outputEvents);
console.log("Error events:", errorEvents);

console.log("\nTesting ParseError metadata from an included file.\n");

await php.writeFile(
    "/main-0.php",
    `<?php
ocho "Hello from PHP!\\n";
$word = "cabbage";
`
);

const wrapperResult = await php.run(`<?php
try {
    include "/main-0.php";
} catch (ParseError $error) {
    echo json_encode([
        "class" => get_class($error),
        "message" => $error->getMessage(),
        "file" => $error->getFile(),
        "line" => $error->getLine(),
        "code" => $error->getCode()
    ]);
}
`);

console.log("Wrapper exit code:", wrapperResult);
console.log("Output events:", outputEvents);
console.log("Error events:", errorEvents);
import { PhpWeb } from "php-wasm/PhpWeb.mjs";
import { mountVFS } from "./vfs.js";
import { highlight as highlightPHP } from "./php-highlighter.js";

const MOUNT_POINT = "/klee";
const RESULT_MARKER = "__KLEE_PHP_RESULT__";

let temporaryFileCounter = 0;

export async function initializePHP(php, vfs) {
    const runtime = await php.binary;
    mountVFS(runtime.FS, vfs);
    return php;
}

function runtimePath(filepath) {
    const relativePath = filepath.replace(/^\/+/, "");
    return `${MOUNT_POINT}/${relativePath}`;
}

function phpString(value) {
    return "'" +
        value
            .replace(/\\/g, "\\\\")
            .replace(/'/g, "\\'") +
        "'";
}

function sourceWithPHPTag(source) {
    if (/^\s*<\?(php|=)/i.test(source)) {
        return source;
    }

    // Keep the user's original line numbers unchanged.
    return "<?php " + source;
}

function isScript(source) {
    return (
        /;\s*$/.test(source.trim()) ||
        /[\r\n]/.test(source) ||
        /^\s*(echo|print|if|else|elseif|foreach|for|while|do|switch|try|throw|return|unset|global|function|class)\b/i.test(source)
    );
}

function sourceFileFromMetadata(filename, temporaryPath, originalFilepath) {
    // The temporary file represents the submitted source.
    if (filename === temporaryPath) {
        return originalFilepath;
    }

    // Convert the mounted filesystem path back to a Klee VFS path.
    if (filename.startsWith(`${MOUNT_POINT}/`)) {
        return filename.slice(MOUNT_POINT.length);
    }

    return filename;
}

function makeErrorReport(error, temporaryPath, originalFilepath) {
    const line = Number(error.line);

    return [{
        errorCode: error.class,
        message: error.message,
        explanation: error.message,
        sourceFile: sourceFileFromMetadata(
            error.file,
            temporaryPath,
            originalFilepath
        ),
        startLine: line,
        startPosition: null,
        endLine: line,
        endPosition: null
    }];
}

async function createService(php, filepath, vfs) {
    await initializePHP(php, vfs);

    const runtime = await php.binary;
    const FS = runtime.FS;

    async function runSource(source, originalFilepath = null, expression = false) {
        const sourcePath = originalFilepath
            ? runtimePath(originalFilepath)
            : MOUNT_POINT;

        const directory = sourcePath.slice(
            0,
            sourcePath.lastIndexOf("/")
        );

        const temporaryPath =
            `${directory}/.klee-${temporaryFileCounter++}.php`;

        const phpSource = expression
            ? `<?php return (${source});`
            : sourceWithPHPTag(source);

        FS.writeFile(temporaryPath, phpSource);

        let result = "";
        let stderr = "";

        const onOutput = event => {
            const detail = event.detail;
            result += Array.isArray(detail)
                ? detail.join("")
                : String(detail);
        };

        const onError = event => {
            const detail = event.detail;
            stderr += Array.isArray(detail)
                ? detail.join("")
                : String(detail);
        };

        php.addEventListener("output", onOutput);
        php.addEventListener("error", onError);

        try {
            const wrapper = `<?php
try {
    $__klee_internal_result = include ${phpString(temporaryPath)};

    echo "\\n${RESULT_MARKER}" . json_encode([
        "result" => (string) $__klee_internal_result,
        "error" => null
    ], JSON_INVALID_UTF8_SUBSTITUTE) . "\\n";

} catch (Throwable $error) {

    echo "\\n${RESULT_MARKER}" . json_encode([
        "result" => "",
        "error" => [
            "class" => get_class($error),
            "message" => $error->getMessage(),
            "file" => $error->getFile(),
            "line" => $error->getLine()
        ]
    ], JSON_INVALID_UTF8_SUBSTITUTE) . "\\n";
}
`;

            await php.run(wrapper);
        } finally {
            php.removeEventListener("output", onOutput);
            php.removeEventListener("error", onError);

            try {
                FS.unlink(temporaryPath);
            } catch {
                // The submitted PHP may itself have removed the file.
            }
        }

        const markerPosition = result.lastIndexOf(RESULT_MARKER);

        if (markerPosition === -1) {
            return {
                result: result + stderr,
                errorReport: []
            };
        }

        const output = result.slice(0, markerPosition);
        const metadataText = result
            .slice(markerPosition + RESULT_MARKER.length)
            .trim();

        let metadata;

        try {
            metadata = JSON.parse(metadataText);
        } catch {
            return {
                result: output + stderr,
                errorReport: []
            };
        }

        return {
            result: expression ? metadata.result : output,
            errorReport: metadata.error
                ? makeErrorReport(
                    metadata.error,
                    temporaryPath,
                    originalFilepath
                )
                : []
        };
    }

    async function execute(source) {
        return runSource(source, null, !isScript(source));
    }

    const decoder = new TextDecoder();
    const source = decoder.decode(vfs.readFile(filepath));

    const initializationResult = await runSource(source, filepath);

    return {
        initializationResult,
        errorReport: [],
        do: execute,
        say: execute,

        highlight(source) {
            return highlightPHP(source);
        }
    };
}

function syntaxOnlyService() {
    const syntaxOnly = () => {
        throw new Error("Cannot execute code in a syntax-only service");
    };

    return {
        initializationResult: {
            result: "",
            errorReport: []
        },
        errorReport: [],
        do: syntaxOnly,
        say: syntaxOnly,

        highlight(source) {
            return highlightPHP(source);
        }
    };
}

export async function initializeWithPHP(php, filepath, vfs) {
    if (vfs === null) {
        return syntaxOnlyService();
    }

    return createService(php, filepath, vfs);
}

export async function initialize(filepath, vfs) {
    if (vfs === null) {
        return syntaxOnlyService();
    }

    return createService(new PhpWeb(), filepath, vfs);
}
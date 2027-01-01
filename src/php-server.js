import { PhpWeb } from "php-wasm/PhpWeb.mjs";
import { mountVFS } from "./vfs.js";
import { highlight as highlightPHP } from "./php-highlighter.js";

export async function initializePHP(php, vfs) {
    const runtime = await php.binary;
    mountVFS(runtime.FS, vfs);
    return php;
}

async function createService(php, filepath, vfs) {
    await initializePHP(php, vfs);

    async function runScript(source) {
        let result = "";

        const onOutput = event => {
            result += event.detail;
        };

        php.addEventListener("output", onOutput);

        try {
            if (!/^\s*<\?(php|=)/i.test(source)) {
                source = "<?php\n" + source;
            }

            await php.run(source);
        } finally {
            php.removeEventListener("output", onOutput);
        }

        return {
            result,
            errorReport: []
        };
    }

    async function execute(source) {
        // PHP statements and multi-line input must use run().
        const isScript =
            /;\s*$/.test(source.trim()) ||
            /[\r\n]/.test(source) ||
            /^\s*(echo|print|if|else|elseif|foreach|for|while|do|switch|try|throw|return|unset|global|function|class)\b/i.test(source);

        if (!isScript) {
            return {
                result: await php.exec(source),
                errorReport: []
            };
        }

        let result = "";

        const onOutput = event => {
            result += event.detail;
        };

        php.addEventListener("output", onOutput);

        try {
            const script = /^\s*<\?(php|=)/i.test(source)
                ? source
                : "<?php\n" + source;

            await php.run(script);
        } finally {
            php.removeEventListener("output", onOutput);
        }

        return {
            result,
            errorReport: []
        };
    }

    const decoder = new TextDecoder();
    const source = decoder.decode(vfs.readFile(filepath));
    const initializationResult = await runScript(source);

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
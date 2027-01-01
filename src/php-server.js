import { PhpWeb } from "php-wasm/PhpWeb.mjs";
import { mountVFS } from "./vfs.js";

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
        return {
            result: await php.exec(source),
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
            return source;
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
            return source;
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
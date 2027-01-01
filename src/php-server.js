import { PhpWeb } from "php-wasm/PhpWeb.mjs";
import { mountVFS } from "./vfs.js";

export async function initializePHP(php, vfs) {
    const runtime = await php.binary;
    mountVFS(runtime.FS, vfs);
    return php;
}

async function createService(php, vfs) {
    await initializePHP(php, vfs);

    async function execute(source) {
        return {
            result: await php.exec(source),
            errorReport: []
        };
    }

    return {
        initializationResult: {
            result: "",
            errorReport: []
        },
        errorReport: [],
        do: execute,
        say: execute,
        highlight(source) {
            return source;
        }
    };
}

export async function initializeWithPHP(php, filepath, vfs) {
    if (vfs === null) {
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

    return createService(php, vfs);
}

export async function initialize(filepath, vfs) {
    if (vfs === null) {
        return initializeWithPHP(null, filepath, null);
    }

    return initializeWithPHP(new PhpWeb(), filepath, vfs);
}
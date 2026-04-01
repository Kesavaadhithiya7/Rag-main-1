const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add support for .cjs and .mjs files
config.resolver.sourceExts.unshift('cjs', 'mjs');

// -----------------------------------------------------------------------
// SHIMS
// -----------------------------------------------------------------------
const nodeShims = path.resolve(__dirname, 'src/services/node-shims.js');

// Create zod/v3 shim pointing at the actual v3 subfolder
const zodV3Path = path.resolve(__dirname, 'node_modules/zod/v3/index.cjs');
const zodV4Path = path.resolve(__dirname, 'node_modules/zod/v4/index.cjs');

config.resolver.extraNodeModules = {
    // Node built-ins
    'fs': nodeShims,
    'path': nodeShims,
    'os': nodeShims,
    'node:fs': nodeShims,
    'node:fs/promises': nodeShims,
    'node:path': nodeShims,
    'node:os': nodeShims,
    'crypto': require.resolve('expo-crypto'),

    // zod subpaths (zod v4 has these but Metro can't auto-resolve subpath exports)
    'zod/v3': zodV3Path,
    'zod/v4': zodV4Path,
    'zod/v4/core': path.resolve(__dirname, 'node_modules/zod/v4/core/index.cjs'),
    'zod/mini': path.resolve(__dirname, 'node_modules/zod/mini/index.cjs'),
};

// -----------------------------------------------------------------------
// CUSTOM RESOLVER
// -----------------------------------------------------------------------
const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
    // 1. Block the main 'langchain' package entirely — it has illegal dynamic imports.
    //    We only use @langchain/core, @langchain/google-genai, @langchain/textsplitters.
    if (moduleName === 'langchain' ||
        moduleName.startsWith('langchain/') ||
        moduleName.includes('langchain/dist/chat_models/universal')) {
        return { type: 'empty' };
    }

    // 2. Handle node:xxx prefix
    if (moduleName.startsWith('node:')) {
        const bare = moduleName.slice(5);
        try {
            return context.resolveRequest(context, bare, platform);
        } catch (e) {
            return { type: 'empty' };
        }
    }

    // 3. Handle zod/v3 and other zod subpaths explicitly
    if (moduleName === 'zod/v3') {
        return { type: 'sourceFile', filePath: zodV3Path };
    }
    if (moduleName === 'zod/v4') {
        return { type: 'sourceFile', filePath: zodV4Path };
    }

    if (originalResolveRequest) {
        return originalResolveRequest(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;

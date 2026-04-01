/**
 * Absolute earliest polyfill to fix LangChain and other Node-centric libraries 
 * that expect Node globals like process.version.
 */

// Force Global Process as very first message
if (typeof global.process === 'undefined') {
    global.process = {
        version: 'v20.0.0',
        env: { NODE_ENV: 'development' },
        nextTick: (cb) => setTimeout(cb, 0),
        platform: 'android'
    };
} else {
    if (!global.process.version) global.process.version = 'v20.0.0';
    if (!global.process.env) global.process.env = { NODE_ENV: 'development' };
    if (!global.process.nextTick) global.process.nextTick = (cb) => setTimeout(cb, 0);
}

// Window alias for some libraries
if (typeof window !== 'undefined' && typeof window.process === 'undefined') {
    window.process = global.process;
}

// Second layer of enforcement via defineProperty
try {
    Object.defineProperty(global.process, 'version', {
        get: () => 'v20.0.0',
        configurable: true
    });
} catch (e) {
    global.process.version = 'v20.0.0';
}

console.log('[Polyfill] Node compatibility layer active:', global.process.version);

// -------------------------------------------------------------------------
// Text Encoding Polyfills (Needed for real-time streaming)
// -------------------------------------------------------------------------
if (typeof global.TextDecoder === 'undefined') {
    global.TextDecoder = class TextDecoder {
        decode(uint8array) {
            if (!uint8array) return '';
            // Basic UTF-8 decode simulation using String.fromCharCode
            let result = '';
            for (let i = 0; i < uint8array.length; i++) {
                result += String.fromCharCode(uint8array[i]);
            }
            return result;
        }
    };
}

if (typeof global.TextEncoder === 'undefined') {
    global.TextEncoder = class TextEncoder {
        encode(str) {
            const arr = new Uint8Array(str.length);
            for (let i = 0; i < str.length; i++) { arr[i] = str.charCodeAt(i); }
            return arr;
        }
    };
}

// -------------------------------------------------------------------------
// STREAM POLYFILLS (Needed for Gemini Streaming)
// -------------------------------------------------------------------------
// Fix for "Cannot read property 'pipeThrough' of undefined" and "pipeTo"
if (typeof global.ReadableStream === 'undefined') {
    global.ReadableStream = class ReadableStream {
        constructor() { this.locked = false; }
        getReader() { return { read: () => Promise.resolve({ done: true, value: undefined }), releaseLock: () => {} }; }
        pipeThrough(t) { return t.readable; }
        pipeTo() { return Promise.resolve(); }
    };
} else {
    if (!global.ReadableStream.prototype.pipeThrough) {
        global.ReadableStream.prototype.pipeThrough = function(t) { return t.readable; };
    }
    if (!global.ReadableStream.prototype.pipeTo) {
        global.ReadableStream.prototype.pipeTo = function() { return Promise.resolve(); };
    }
}

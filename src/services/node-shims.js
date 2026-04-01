// Comprehensive shims for Node.js modules in React Native
export const existsSync = () => false;
export const readFileSync = () => '';
export const writeFile = () => { };
export const writeFileSync = () => { };
export const mkdirSync = () => { };
export const statSync = () => ({ isDirectory: () => false });
export const unlinkSync = () => { };

export const promises = {
    readFile: async () => '',
    writeFile: async () => { },
    mkdir: async () => { },
    stat: async () => ({ isDirectory: () => false }),
    unlink: async () => { },
};

export const join = (...args) => args.join('/');
export const resolve = (...args) => args.join('/');
export const dirname = (p) => p.split('/').slice(0, -1).join('/');

export default {
    existsSync,
    readFileSync,
    writeFile,
    writeFileSync,
    mkdirSync,
    statSync,
    unlinkSync,
    promises,
    join,
    resolve,
    dirname,
};

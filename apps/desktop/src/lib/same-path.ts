const pathKey = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/** Same folder, whatever the slashes: git prints `C:/repo` where Windows hands us `C:\repo`. */
export const samePath = (a: string, b: string) => pathKey(a) === pathKey(b)

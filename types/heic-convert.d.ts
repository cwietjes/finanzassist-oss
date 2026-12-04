declare module 'heic-convert' {
    const convert: (opts: { buffer: Buffer | Uint8Array | ArrayBuffer; format: 'JPEG' | 'PNG'; quality?: number }) => Promise<ArrayBuffer>;
    export default convert;
}

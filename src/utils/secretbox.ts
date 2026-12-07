// NaCl/libsodium crypto_secretbox_easy (XSalsa20-Poly1305), Node's crypto module has no XSalsa20

const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]; // "expand 32-byte k"

const rotl = (value: number, shift: number): number => (value << shift) | (value >>> (32 - shift));

const salsaRounds = (state: Uint32Array): Uint32Array => {
  const x = Uint32Array.from(state);

  const quarterRound = (a: number, b: number, c: number, d: number) => {
    x[b] = (x[b] as number) ^ rotl(((x[a] as number) + (x[d] as number)) | 0, 7);
    x[c] = (x[c] as number) ^ rotl(((x[b] as number) + (x[a] as number)) | 0, 9);
    x[d] = (x[d] as number) ^ rotl(((x[c] as number) + (x[b] as number)) | 0, 13);
    x[a] = (x[a] as number) ^ rotl(((x[d] as number) + (x[c] as number)) | 0, 18);
  };

  for (let i = 0; i < 10; i++) {
    quarterRound(0, 4, 8, 12);
    quarterRound(5, 9, 13, 1);
    quarterRound(10, 14, 2, 6);
    quarterRound(15, 3, 7, 11);
    quarterRound(0, 1, 2, 3);
    quarterRound(5, 6, 7, 4);
    quarterRound(10, 11, 8, 9);
    quarterRound(15, 12, 13, 14);
  }

  return x;
};

const initState = (key: Buffer, input: Buffer): Uint32Array => {
  const state = new Uint32Array(16);
  state[0] = SIGMA[0] as number;
  state[5] = SIGMA[1] as number;
  state[10] = SIGMA[2] as number;
  state[15] = SIGMA[3] as number;
  for (let i = 0; i < 4; i++) {
    state[1 + i] = key.readUInt32LE(i * 4);
    state[11 + i] = key.readUInt32LE(16 + i * 4);
    state[6 + i] = input.readUInt32LE(i * 4);
  }

  return state;
};

const hsalsa20 = (key: Buffer, input: Buffer): Buffer => {
  const x = salsaRounds(initState(key, input));

  const out = Buffer.alloc(32);
  [0, 5, 10, 15, 6, 7, 8, 9].forEach((index, i) => out.writeUInt32LE(x[index] as number, i * 4));

  return out;
};

const salsa20Stream = (key: Buffer, nonce: Buffer, length: number): Buffer => {
  const out = Buffer.alloc(Math.ceil(length / 64) * 64);
  const input = Buffer.alloc(16);
  nonce.copy(input);

  for (let block = 0; block * 64 < length; block++) {
    input.writeBigUInt64LE(BigInt(block), 8);
    const state = initState(key, input);
    const x = salsaRounds(state);
    for (let i = 0; i < 16; i++) {
      out.writeUInt32LE(((x[i] as number) + (state[i] as number)) >>> 0, block * 64 + i * 4);
    }
  }

  return out.subarray(0, length);
};

const readLE = (buffer: Buffer): bigint => BigInt(`0x${Buffer.from(buffer).reverse().toString('hex')}`);

const poly1305 = (key: Buffer, message: Buffer): Buffer => {
  const p = (1n << 130n) - 5n;
  const r = readLE(key.subarray(0, 16)) & 0x0ffffffc0ffffffc0ffffffc0fffffffn;
  const s = readLE(key.subarray(16, 32));

  let accumulator = 0n;
  for (let i = 0; i < message.length; i += 16) {
    const chunk = message.subarray(i, i + 16);
    accumulator = ((accumulator + readLE(chunk) + (1n << BigInt(chunk.length * 8))) * r) % p;
  }

  const tag = (accumulator + s) & ((1n << 128n) - 1n);

  return Buffer.from(tag.toString(16).padStart(32, '0'), 'hex').reverse();
};

/** Returns Poly1305 tag (16 bytes) followed by the XSalsa20 encrypted message, like libsodium's crypto_secretbox_easy. */
export const secretboxEasy = (message: Buffer, nonce: Buffer, key: Buffer): Buffer => {
  const stream = salsa20Stream(hsalsa20(key, nonce.subarray(0, 16)), nonce.subarray(16, 24), message.length + 32);

  const cipherText = Buffer.alloc(message.length);
  for (let i = 0; i < message.length; i++) {
    cipherText[i] = (message[i] as number) ^ (stream[i + 32] as number);
  }

  return Buffer.concat([poly1305(stream.subarray(0, 32), cipherText), cipherText]);
};
